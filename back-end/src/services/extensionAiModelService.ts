import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ClassConstructor, instanceToPlain } from "class-transformer";
import { Prisma } from ".prisma/client";

import { logger } from "../logger";
import { canonicalizeJson, plainToInstanceViaJSON } from "../utils";
import {
  AiModel,
  AiModelGenerationInputSlot,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AiModelSpecifications,
  AssetKind,
  CaptionInstruction,
  ConstantsRegistry,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  ExtensionAiModel,
  FieldLengths,
  ImageTag,
  type Json,
  Manifest,
  ManifestCapability,
  ManifestCapabilityId
} from "../dtos/app.dtos";
import { BasisInstruction } from "../dtos/extension.dtos";
import { shortTechnicalIdPattern } from "../dtos/common.dtos";
import { ExtendedManifest, ExtensionRegistry } from "./extensionRegistry";
import { ExtensionConnectionRegistry } from "./extensionConnectionRegistry";
import { ExtensionSettingsService } from "./extensionSettingsService";
import { EventEntity, ExtensionEventAction, NotifierService } from "./notifierService";
import { RegularDatabaseService } from "./regularDatabaseService";
import { validateParametersJsonSchema } from "./utils/ajvWrapper";
import { parametersChecker, StringNature } from "./utils/parametersChecker";


export const GENERATION_MODALITIES: ReadonlySet<AiModelModality> = new Set<AiModelModality>([
  AiModelModality.ImageGeneration,
  AiModelModality.ImageEditing,
  AiModelModality.ImageInpainting,
  AiModelModality.ImageOutpainting,
  AiModelModality.ImageUpscaling,
  AiModelModality.ImageBackgroundRemoval
]);

const MAXIMUM_SPECIFICATIONS_SIZE_IN_BYTES = 64 * 1_024;
const shortTechnicalIdRegExp = new RegExp(shortTechnicalIdPattern);

type WithAiModel = { aiModel: AiModel };

export type CapabilityAdditionalCaptions = WithAiModel & { question: string };

export type CapabilityAdditionalEligibleTags = CapabilityAdditionalCaptions & { tags: ImageTag[] };

export type CapabilityAdditionalEmbeddings = WithAiModel;

export type CapabilityAdditionalParameters =
  { captions: CapabilityAdditionalCaptions[] } |
  { eligibleTags: CapabilityAdditionalEligibleTags[] } |
  { embeddings: CapabilityAdditionalEmbeddings[] };

@Injectable()
export class ExtensionAiModelService
  implements OnModuleInit, OnModuleDestroy
{

  constructor(private readonly regularDatabaseService: RegularDatabaseService, private readonly extensionRegistry: ExtensionRegistry, private readonly extensionConnectionRegistry: ExtensionConnectionRegistry, private readonly extensionSettingsService: ExtensionSettingsService, private readonly notifierService: NotifierService)
  {
    logger.debug("Instantiating an ExtensionAiModelService");
  }

  async onModuleInit(): Promise<void>
  {
    this.extensionSettingsService.setOnSettingsApplied((id: string) =>
    {
      void this.triggerAiModelsDeclaration(id);
    });
    logger.debug("The initializing of a ExtensionAiModelService is over");
  }

  onModuleDestroy(): void
  {
    logger.debug("Destroying an ExtensionAiModelService");
    this.extensionSettingsService.setOnSettingsApplied(undefined);
    logger.debug("Destroyed an ExtensionAiModelService");
  }

  async setAiModels(id: string, models: AiModel[]): Promise<ExtensionAiModel[]>
  {
    logger.info(`Setting the AI models of the extension with id '${id}'`);
    const manifest: ExtendedManifest = await this.extensionRegistry.getOrThrow(id);
    const hasImageGenerationCapability = Manifest.hasAiModelCapabilities(manifest, ManifestCapabilityId.ImageGeneration);
    const technicalIds = models.map((model: AiModel) => model.technicalId);
    const technicalIdsSet = new Set<string>(technicalIds);
    if (technicalIdsSet.size !== technicalIds.length)
    {
      parametersChecker.throwBadParameterError("The models contain duplicate technical identifiers");
    }

    const normalizedModels: AiModel[] = models.map((model: AiModel, index: number) => this.validateAndNormalizeModel(index, model, hasImageGenerationCapability));

    const existingModels = await this.findAiModels(id);
    const hasModelsChanged = this.haveAiModelsChanged(existingModels, normalizedModels);
    if (hasModelsChanged === true)
    {
      const operations: Prisma.PrismaPromise<Prisma.BatchPayload>[] = [ this.regularDatabaseService.aiModel.deleteMany({ where: { extensionId: id } }) ];
      if (normalizedModels.length > 0)
      {
        operations.push(this.regularDatabaseService.aiModel.createMany({
          data: normalizedModels.map((model: AiModel) => ({
            extensionId: id,
            technicalId: model.technicalId,
            name: model.name,
            comment: model.comment,
            modalities: model.modalities,
            specifications: model.specifications === undefined ? undefined : instanceToPlain(model.specifications, { exposeUnsetFields: false })
          }))
        }));
      }
      // We overwrite the previous models atomically
      await this.regularDatabaseService.prisma.$transaction(operations);
    }

    // We delete the instruction items which do not have a matching "technicalId" with the latest AI models or whose model no longer supports that modality
    const perTechnicalIdModelsMap = new Map(normalizedModels.map(model => [ model.technicalId, model ]));
    let hasInstructionsChanged = false;
    for (const instructionClass of [ CaptionInstruction, EligibleTagsInstruction, EmbeddingInstruction ])
    {
      const constructorClass: ClassConstructor<CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction> = instructionClass;
      const instructions = await this.getPersistedSettingsInstructions(id, constructorClass);
      const targetModality = instructionClass === CaptionInstruction ? AiModelModality.ImageCaptions : (instructionClass === EligibleTagsInstruction ? AiModelModality.ImageEligibleTags : AiModelModality.ImageEmbeddings);
      const filteredInstructions = instructions.filter(instruction =>
      {
        const model = perTechnicalIdModelsMap.get(instruction.aiModelTechnicalId);
        return model !== undefined && model.modalities.includes(targetModality);
      });
      if (filteredInstructions.length !== instructions.length)
      {
        await this.setPersistedSettingsInstructions(id, filteredInstructions, constructorClass);
        hasInstructionsChanged = true;
      }
    }

    if (hasModelsChanged === true || hasInstructionsChanged === true)
    {
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.AiModels, undefined, { id });
    }

    return await this.findAiModels(id);
  }

  async listAiModels(): Promise<ExtensionAiModel[]>
  {
    logger.debug("Listing all extensions AI models");
    return await this.findAiModels();
  }

  async findAiModels(extensionId?: string): Promise<ExtensionAiModel[]>
  {
    const entities = await this.regularDatabaseService.aiModel.findMany({
      where: extensionId === undefined ? undefined : { extensionId },
      orderBy: [ { extensionId: "asc" }, { technicalId: "asc" } ]
    });
    return entities.map((entity) =>
    {
      const specifications = entity.specifications === null ? undefined : plainToInstanceViaJSON(AiModelSpecifications, entity.specifications as unknown as Json);
      return new ExtensionAiModel(entity.extensionId, entity.technicalId, entity.name, entity.comment === null ? undefined : entity.comment, entity.modalities as unknown as AiModelModality[], entity.creationDate.getTime(), specifications);
    });
  }

  async deleteForExtension(id: string): Promise<void>
  {
    logger.debug(`Deleting AI models for the extension with id '${id}'`);
    await this.regularDatabaseService.aiModel.deleteMany({ where: { extensionId: id } });
  }

  async declareAiModels(id: string): Promise<ExtensionAiModel[]>
  {
    logger.info(`Requesting AI models declaration for the extension with id '${id}'`);
    const manifest: ExtendedManifest = await this.extensionRegistry.getOrThrow(id);
    if (Manifest.hasAiModelCapabilities(manifest) === false)
    {
      parametersChecker.throwBadParameter("id", id, "the extension does not declare any AI model capability");
    }
    this.extensionRegistry.checkNotPaused(id);
    this.extensionConnectionRegistry.checkConnected(id);

    const settings = await this.extensionSettingsService.getSettings(id);
    type AiModelsDeclarationResult = { readonly success: true } | { readonly success: false; readonly error: string };
    const result = await this.notifierService.emitAndWait<AiModelsDeclarationResult>(EventEntity.Extension, ExtensionEventAction.DeclareAiModels, undefined, {
      id,
      value: settings.value
    }, id, `the extension with id '${id}' to declare its AI models`);
    if (result.success === false)
    {
      parametersChecker.throwInternalError(result.error);
    }
    return await this.findAiModels(id);
  }

  async triggerAiModelsDeclaration(id: string): Promise<void>
  {
    const manifest = await this.extensionRegistry.get(id);
    if (manifest === undefined || Manifest.hasAiModelCapabilities(manifest) === false)
    {
      return;
    }
    if (this.extensionRegistry.isPaused(id) === true || this.extensionConnectionRegistry.isConnected(id) === false)
    {
      return;
    }
    try
    {
      await this.declareAiModels(id);
    }
    catch (error: unknown)
    {
      logger.warn(`Automatic AI models declaration failed for the extension with id '${id}'. Reason: '${error instanceof Error ? error.message : String(error)}'`);
    }
  }

  async getCaptionInstructions(id: string): Promise<CaptionInstruction[]>
  {
    logger.info(`Getting the caption instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    return await this.getPersistedSettingsInstructions<CaptionInstruction>(id, CaptionInstruction);
  }

  async setCaptionInstructions(id: string, captionInstructions: CaptionInstruction[]): Promise<CaptionInstruction[]>
  {
    logger.info(`Setting the caption instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    const instructions = await this.checkSettingsInstructions<CaptionInstruction>(id, captionInstructions, CaptionInstruction);
    await this.setPersistedSettingsInstructions<CaptionInstruction>(id, instructions, CaptionInstruction);
    return instructions;
  }

  async getEligibleTagsInstructions(id: string): Promise<EligibleTagsInstruction[]>
  {
    logger.info(`Getting the eligible tags instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    return await this.getPersistedSettingsInstructions<EligibleTagsInstruction>(id, EligibleTagsInstruction);
  }

  async setEligibleTagsInstructions(id: string, eligibleTagsInstructions: EligibleTagsInstruction[]): Promise<EligibleTagsInstruction[]>
  {
    logger.info(`Setting the eligible tags instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    const instructions = await this.checkSettingsInstructions<EligibleTagsInstruction>(id, eligibleTagsInstructions, EligibleTagsInstruction);

    const tagsPlaceholder = ConstantsRegistry.tagsPlaceholder;
    for (let index = 0; index < instructions.length; index++)
    {
      const instruction = instructions[index];
      if (instruction.question.includes(tagsPlaceholder) === false)
      {
        parametersChecker.throwBadParameter(`[${index}].question`, instruction.question, `it does not contain the '${tagsPlaceholder}' string`);
      }
    }
    await this.setPersistedSettingsInstructions<EligibleTagsInstruction>(id, instructions, EligibleTagsInstruction);
    return instructions;
  }

  async getEmbeddingInstructions(id: string): Promise<EmbeddingInstruction[]>
  {
    logger.info(`Getting the embedding instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    return await this.getPersistedSettingsInstructions<EmbeddingInstruction>(id, EmbeddingInstruction);
  }

  async setEmbeddingInstructions(id: string, embeddingInstructions: EmbeddingInstruction[]): Promise<EmbeddingInstruction[]>
  {
    logger.info(`Setting the embedding instructions of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    const instructions = await this.checkSettingsInstructions<EmbeddingInstruction>(id, embeddingInstructions, EmbeddingInstruction);
    await this.setPersistedSettingsInstructions<EmbeddingInstruction>(id, instructions, EmbeddingInstruction);
    return instructions;
  }

  async computeCapabilityAdditionalParameters(id: string, capability: ManifestCapability, appliesOnlyIfIsAuto: boolean): Promise<CapabilityAdditionalParameters | undefined>
  {
    if (capability.isCaptions() === false && capability.isEligibleTags() === false && capability.id !== ManifestCapabilityId.ImageEmbeddings)
    {
      return undefined;
    }

    function findAiModel<T extends BasisInstruction>(instruction: T, models: ExtensionAiModel[]): AiModel
    {
      const extensionAiModel = models.find((aiModel) => aiModel.technicalId === instruction.aiModelTechnicalId);
      // The AI model cannot be undefined, because of the harness in the "setAiModels()" method
      const { extensionId, creationDate, ...aiModel } = extensionAiModel!;
      return aiModel;
    }

    if (capability.id === ManifestCapabilityId.ImageFeatures)
    {
      const instructions = await this.getCaptionInstructions(id);
      let captions: CapabilityAdditionalCaptions[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        captions = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel, question: instruction.question };
        });
      }
      return { captions };
    }
    else if (capability.id === ManifestCapabilityId.ImageTags)
    {
      const instructions = await this.getEligibleTagsInstructions(id);
      let eligibleTags: CapabilityAdditionalEligibleTags[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        eligibleTags = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel, question: instruction.question, tags: instruction.tags };
        });
      }
      return { eligibleTags };
    }
    else if (capability.id === ManifestCapabilityId.ImageEmbeddings)
    {
      const instructions = await this.getEmbeddingInstructions(id);
      let embeddings: CapabilityAdditionalEmbeddings[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        embeddings = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel };
        });
      }
      return { embeddings };
    }
    return undefined;
  }

  private async getPersistedSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, theClass: ClassConstructor<T>): Promise<T[]>
  {
    const isForCaptions = theClass === (CaptionInstruction as any);
    const isForEligibleTags = theClass === (EligibleTagsInstruction as any);
    const select = isForCaptions ? { captions: true } : (isForEligibleTags ? { eligibleTags: true } : { embeddings: true });
    const result = await this.regularDatabaseService.extensionSettings.findUnique({
      select: select,
      where: { extensionId: id }
    });
    if (result == null)
    {
      return [];
    }
    const values: Prisma.JsonArray = (isForCaptions ? result.captions : (isForEligibleTags ? result.eligibleTags : (result as any).embeddings)) as Prisma.JsonArray;
    return values === null ? [] : values.map(value => plainToInstanceViaJSON(theClass, value as unknown as T));
  }

  private async setPersistedSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, instructions: T[], theClass: ClassConstructor<T>): Promise<void>
  {
    const isForCaptions = theClass === (CaptionInstruction as any);
    const isForEligibleTags = theClass === (EligibleTagsInstruction as any);
    const value = instanceToPlain<T>(instructions);
    const update = isForCaptions ? { captions: value } : (isForEligibleTags ? { eligibleTags: value } : { embeddings: value });
    await this.regularDatabaseService.extensionSettings.upsert({
      where: { extensionId: id },
      create: { extensionId: id, ...update },
      update
    });
  }

  private async checkSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, instructions: T[], theClass: ClassConstructor<T>): Promise<T[]>
  {
    const technicalIds = instructions.map((entry) => entry.aiModelTechnicalId);
    if (new Set<string>(technicalIds).size !== technicalIds.length)
    {
      parametersChecker.throwBadParameterError(`There are duplicate technical identifiers`);
    }
    const checkedInstructions: T[] = [];
    for (let index = 0; index < instructions.length; index++)
    {
      checkedInstructions.push(await parametersChecker.checkObject<T>(theClass, instructions[index], `The item with index '${index}' is invalid`));
    }
    const models = await this.findAiModels(id);
    for (let index = 0; index < instructions.length; index++)
    {
      const instruction = instructions[index];
      const model = models.find((candidateModel) => candidateModel.technicalId === instruction.aiModelTechnicalId);
      if (model === undefined)
      {
        parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, "there is no AI model with that technical identifier");
      }
      if (theClass === (CaptionInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageCaptions) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageCaptions}' modality`);
        }
      }
      else if (theClass === (EligibleTagsInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageEligibleTags) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageEligibleTags}' modality`);
        }
      }
      else if (theClass === (EmbeddingInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageEmbeddings) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageEmbeddings}' modality`);
        }
      }
    }
    return checkedInstructions.sort((instruction1, instruction2) => instruction1.aiModelTechnicalId.localeCompare(instruction2.aiModelTechnicalId));
  }

  private validateAndNormalizeModel(index: number, model: AiModel, hasImageGenerationCapability: boolean): AiModel
  {
    const modelPath = `[${index}]`;
    parametersChecker.checkString(`${modelPath}.technicalId`, model.technicalId, FieldLengths.l128, StringNature.TechnicalRelaxed);
    parametersChecker.checkString(`${modelPath}.name`, model.name, FieldLengths.l256, StringNature.Free);
    parametersChecker.checkString(`${modelPath}.comment`, model.comment, FieldLengths.l1k, StringNature.Free, true);
    if (model.modalities.length === 0)
    {
      parametersChecker.throwBadParameter(`${modelPath}.modalities`, model.modalities, "it must be a non-empty array");
    }

    const hasGenerationModality = model.modalities.some(modality => GENERATION_MODALITIES.has(modality) === true);
    // We normalize an empty specifications object to undefined
    const normalizedSpecifications = model.specifications !== undefined && model.specifications.imageGeneration !== undefined ? model.specifications : undefined;

    if (hasGenerationModality === true)
    {
      if (hasImageGenerationCapability === false)
      {
        parametersChecker.throwBadParameter(`${modelPath}.modalities`, model.modalities, `the extension manifest does not declare the '${ManifestCapabilityId.ImageGeneration}' capability`);
      }
      if (normalizedSpecifications?.imageGeneration === undefined)
      {
        parametersChecker.throwBadParameter(`${modelPath}.specifications.imageGeneration`, undefined, "it is required when a generation modality is declared");
      }
    }
    else if (normalizedSpecifications?.imageGeneration !== undefined)
    {
      parametersChecker.throwBadParameter(`${modelPath}.specifications.imageGeneration`, undefined, "it is only allowed when a generation modality is declared");
    }

    if (normalizedSpecifications?.imageGeneration !== undefined)
    {
      const serializedSizeInBytes = Buffer.byteLength(JSON.stringify(normalizedSpecifications), "utf8");
      if (serializedSizeInBytes > MAXIMUM_SPECIFICATIONS_SIZE_IN_BYTES)
      {
        parametersChecker.throwBadParameter(`${modelPath}.specifications`, undefined, `its serialized size (${serializedSizeInBytes} bytes) exceeds the ${MAXIMUM_SPECIFICATIONS_SIZE_IN_BYTES}-byte limit`);
      }
      this.validateImageGenerationSpecification(`${modelPath}.specifications.imageGeneration`, normalizedSpecifications.imageGeneration);
    }

    return new AiModel(model.technicalId, model.name, model.comment, model.modalities, normalizedSpecifications);
  }

  private validateImageGenerationSpecification(specificationPath: string, specification: AiModelImageGenerationSpecification): void
  {
    if (specification.prompt?.maximumLength !== undefined && specification.prompt.maximumLength < 1)
    {
      parametersChecker.throwBadParameter(`${specificationPath}.prompt.maximumLength`, specification.prompt.maximumLength, "it must be at least 1");
    }
    if (specification.output?.maximumCount !== undefined && specification.output.maximumCount < 1)
    {
      parametersChecker.throwBadParameter(`${specificationPath}.output.maximumCount`, specification.output.maximumCount, "it must be at least 1");
    }
    if (specification.inputSlots !== undefined)
    {
      this.validateInputSlots(`${specificationPath}.inputSlots`, specification.inputSlots);
    }
    if (specification.parameters !== undefined)
    {
      validateParametersJsonSchema(specification.parameters, `${specificationPath}.parameters`);
    }
  }

  private validateInputSlots(slotsPath: string, inputSlots: AiModelGenerationInputSlot[]): void
  {
    const seenSlotIds = new Set<string>();
    for (let slotIndex = 0; slotIndex < inputSlots.length; slotIndex++)
    {
      const inputSlot = inputSlots[slotIndex];
      const slotPath = `${slotsPath}[${slotIndex}]`;
      if (shortTechnicalIdRegExp.test(inputSlot.id) === false)
      {
        parametersChecker.throwBadParameter(`${slotPath}.id`, inputSlot.id, "it does not match the short technical identifier pattern");
      }
      if (seenSlotIds.has(inputSlot.id) === true)
      {
        parametersChecker.throwBadParameter(`${slotPath}.id`, inputSlot.id, "duplicate slot identifier within the same model");
      }
      seenSlotIds.add(inputSlot.id);
      if (inputSlot.minimumCount < 0)
      {
        parametersChecker.throwBadParameter(`${slotPath}.minimumCount`, inputSlot.minimumCount, "it must be greater than or equal to 0");
      }
      if (inputSlot.maximumCount < 1)
      {
        parametersChecker.throwBadParameter(`${slotPath}.maximumCount`, inputSlot.maximumCount, "it must be at least 1");
      }
      if (inputSlot.minimumCount > inputSlot.maximumCount)
      {
        parametersChecker.throwBadParameter(`${slotPath}.minimumCount`, inputSlot.minimumCount, `it cannot exceed maximumCount (${inputSlot.maximumCount})`);
      }
      if (inputSlot.acceptedAssets !== undefined)
      {
        const seenKinds = new Set<AssetKind>();
        for (let assetIndex = 0; assetIndex < inputSlot.acceptedAssets.length; assetIndex++)
        {
          const acceptedAsset = inputSlot.acceptedAssets[assetIndex];
          if (seenKinds.has(acceptedAsset.kind) === true)
          {
            parametersChecker.throwBadParameter(`${slotPath}.acceptedAssets[${assetIndex}].kind`, acceptedAsset.kind, "duplicate accepted asset kind within the same slot");
          }
          seenKinds.add(acceptedAsset.kind);
          if (acceptedAsset.formats !== undefined && acceptedAsset.formats.length === 0)
          {
            parametersChecker.throwBadParameter(`${slotPath}.acceptedAssets[${assetIndex}].formats`, acceptedAsset.formats, "it must not be empty when specified");
          }
        }
      }
    }
  }

  private haveAiModelsChanged(existingModels: ExtensionAiModel[], incomingModels: AiModel[]): boolean
  {
    if (existingModels.length !== incomingModels.length)
    {
      return true;
    }
    const existingByTechnicalId = new Map(existingModels.map(model => [ model.technicalId, model ]));
    for (const incoming of incomingModels)
    {
      const existing = existingByTechnicalId.get(incoming.technicalId);
      if (existing === undefined || existing.name !== incoming.name || existing.comment !== incoming.comment)
      {
        return true;
      }
      if (existing.modalities.length !== incoming.modalities.length)
      {
        return true;
      }
      const existingModalities = [ ...existing.modalities ].sort();
      const incomingModalities = [ ...incoming.modalities ].sort();
      if (existingModalities.some((modality, index) => modality !== incomingModalities[index]) === true)
      {
        return true;
      }
      if (canonicalizeJson(existing.specifications) !== canonicalizeJson(incoming.specifications))
      {
        return true;
      }
    }
    return false;
  }

}
