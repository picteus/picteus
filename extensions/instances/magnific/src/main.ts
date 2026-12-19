import fs from "node:fs";
import path from "node:path";

import AdmZip from "adm-zip";

import {
  Communicator,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  ExtensionDiagnosticKey,
  GenerationError,
  GenerationErrorCode,
  type GenerationProviderState,
  type GenerationRecipe,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageGenerationContext,
  type ImageGenerationPollResult,
  type ImageGenerationRequest,
  type ImageGenerationResult,
  type ImageGenerationSubmitResult,
  type Information,
  type InstructionsPrompt,
  PicteusError,
  PicteusExtension,
  PromptKind,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import { computeMagnificRecipeUi } from "./instructions.js";
import { MAGNIFIC_PROVIDER_NAME, MagnificClient, MagnificError } from "./magnificClient.js";
import { MagnificImageGenerator } from "./magnificImageGenerator.js";


class MagnificExtension extends PicteusExtension
{

  private static readonly apiKeySettingName = "apiKey";

  private readonly providerImageGenerator: MagnificImageGenerator = new MagnificImageGenerator(this.getApiHelper());

  private providerApiKey?: string;

  private providerClient?: MagnificClient;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousApiKey: string | undefined = this.providerApiKey;
    this.providerApiKey = value[MagnificExtension.apiKeySettingName];
    this.providerClient = this.providerApiKey === undefined ? undefined : new MagnificClient(this.providerApiKey);

    await this.onAssess(communicator, value);

    if (reason === SetupReason.Start)
    {
      await this.getApiHelper().repositories.ensureExtensionRepository();
      try
      {
        await this.installChromeExtension();
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Could not install the Chrome extension. Reason: '${PicteusError.extractMessage(error)}'`, "error");
      }
    }

    if (reason === SetupReason.Settings && this.providerApiKey !== previousApiKey)
    {
      if (this.providerClient !== undefined)
      {
        await this.onDeclareAiModels(communicator, value);
      }
      else
      {
        await this.getApiHelper().extension.deleteDiagnostics(ExtensionDiagnosticKey.AiModels);
      }
    }
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const rawApiKey: string | undefined = value[MagnificExtension.apiKeySettingName];
    const diagnostics: Diagnostic[] = [];
    let information: Information | undefined = undefined;
    if (rawApiKey === undefined)
    {
      diagnostics.push(
        {
          severity: DiagnosticSeverity.Warning,
          concern: DiagnosticConcern.Configuration,
          title: `${MAGNIFIC_PROVIDER_NAME} extension is not configured`,
          explanation: `The ${MAGNIFIC_PROVIDER_NAME} API key is missing.`,
          action: "Configure the extension settings."
        }
      );
    }
    else
    {
      information = { content: `The **${MAGNIFIC_PROVIDER_NAME}** API key is configured.` };
    }

    await this.getApiHelper().extension.setReport(diagnostics, information);
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    const client: MagnificClient | undefined = this.providerClient;
    if (client === undefined)
    {
      return;
    }

    await this.getApiHelper().extension.declareAiModels(
      async () =>
      {
        const models = client.getAvailableModels();
        return models.map(model => ({
          ...model,
          specifications: { imageGeneration: this.providerImageGenerator.computeSpecification(model.technicalId) }
        }));
      },
      {
        classifyConcern: (error: unknown) =>
          error instanceof MagnificError && error.code === GenerationErrorCode.Authentication
            ? DiagnosticConcern.Authentication
            : DiagnosticConcern.Connectivity,
        formatErrorExplanation: (error: unknown) =>
          `Failed to declare ${MAGNIFIC_PROVIDER_NAME} models. Reason: ${PicteusError.extractMessage(error)}`
      }
    );
  }

  protected async onGenerateImage(
    _communicator: Communicator,
    request: ImageGenerationRequest,
    context: ImageGenerationContext
  ): Promise<ImageGenerationResult>
  {
    return await this.providerImageGenerator.generateImage(this.getProviderClientOrThrow(), request, context);
  }

  protected async onSubmitImageGeneration(_communicator: Communicator, request: ImageGenerationRequest): Promise<ImageGenerationSubmitResult>
  {
    return await this.providerImageGenerator.submitImageGeneration(this.getProviderClientOrThrow(), request);
  }

  protected async onPollImageGeneration(
    _communicator: Communicator,
    request: ImageGenerationRequest,
    providerJobId: string,
    providerState?: GenerationProviderState
  ): Promise<ImageGenerationPollResult>
  {
    return await this.providerImageGenerator.pollImageGeneration(this.getProviderClientOrThrow(), request, providerJobId, providerState);
  }

  protected async onImageCreated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTagsAndFeatures(imageId);
  }

  protected async onImageUpdated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTagsAndFeatures(imageId);
  }

  protected async onComputeImageTags(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTags(imageId, await this.extractApplicationMetadataRecipe(imageId));
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeFeatures(imageId, await this.extractApplicationMetadataRecipe(imageId));
  }

  private getProviderClientOrThrow(): MagnificClient
  {
    if (this.providerClient === undefined)
    {
      throw new GenerationError(GenerationErrorCode.Authentication, `The ${MAGNIFIC_PROVIDER_NAME} API key is not configured`);
    }
    return this.providerClient;
  }

  private async computeTagsAndFeatures(imageId: string): Promise<void>
  {
    const recipe: GenerationRecipe | undefined = await this.extractApplicationMetadataRecipe(imageId);
    await this.computeTags(imageId, recipe);
    await this.computeFeatures(imageId, recipe);
  }

  private async computeTags(imageId: string, recipe: GenerationRecipe | undefined): Promise<void>
  {
    if (recipe === undefined)
    {
      return;
    }
    await this.getApiHelper().images.setSelfTag(imageId, recipe.prompt.kind === PromptKind.Instructions);
  }

  private async computeFeatures(imageId: string, recipe: GenerationRecipe | undefined): Promise<void>
  {
    if (recipe === undefined)
    {
      return;
    }
    if (recipe.prompt.kind !== PromptKind.Instructions)
    {
      return;
    }
    const prompt: InstructionsPrompt = recipe.prompt as InstructionsPrompt;
    const instructions: Record<string, unknown> = prompt.value;
    const recipeUi = instructions["metadata"] !== undefined
      ? computeMagnificRecipeUi(instructions)
      : this.providerImageGenerator.buildRecipeUi(instructions);
    await this.getApiHelper().images.ensureFeatures(imageId, [
      {
        type: ImageFeatureType.Recipe,
        format: ImageFeatureFormat.Ui,
        value: recipeUi.toString()
      }
    ]);
  }

  private async extractApplicationMetadataRecipe(imageId: string): Promise<GenerationRecipe | undefined>
  {
    const applicationMetadata = await this.getApiHelper().images.getApplicationMetadata(imageId);
    const magnificApplicationMetadataItem = applicationMetadata.items.find(item => item.extensionId === this.extensionId);
    if (magnificApplicationMetadataItem === undefined)
    {
      return undefined;
    }
    return magnificApplicationMetadataItem.value as GenerationRecipe;
  }

  private async installChromeExtension(): Promise<void>
  {
    const distributionDirectoryPath = path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "dist");
    const fileNames = fs.readdirSync(distributionDirectoryPath);
    for (const fileName of fileNames)
    {
      if (fileName.endsWith(".zip") === true)
      {
        this.logger.debug("Repackaging the Chrome extension");
        // We need a fresh new zip to avoid issues with AdmZip when modifying entries
        const newZip: AdmZip = new AdmZip();
        {
          const zip: AdmZip = new AdmZip(fs.readFileSync(path.join(distributionDirectoryPath, fileName)));
          // We add all existing entries
          const entryPrefix = "package/";
          const entryName = `${entryPrefix}manifest.json`;
          for (const entry of zip.getEntries())
          {
            if (entry.entryName !== entryName)
            {
              newZip.addFile(entry.entryName.substring(entryPrefix.length), entry.getData(), entry.comment, entry.attr);
            }
          }
          const entry = zip.getEntry(entryName);
          if (entry !== null)
          {
            const manifest = JSON.parse(entry.getData().toString("utf-8"));
            manifest["action"]["default_title"] = JSON.stringify(
              {
                webServicesBaseUrl: this.webServicesBaseUrl,
                apiKey: this.apiKey
              }
            );
            newZip.addFile(entryName.substring(entryPrefix.length), Buffer.from(JSON.stringify(manifest)));
          }
        }

        const buffer: Buffer = await newZip.toBufferPromise();
        const blob = new Blob([ Buffer.from(buffer) ]);
        await this.getExtensionApi().extensionInstallChromeExtension(
          {
            id: this.extensionId,
            chromeExtensionName: `Picteus ${MAGNIFIC_PROVIDER_NAME}`,
            body: blob
          }
        );
        break;
      }
    }
  }

}

new MagnificExtension().run().catch((error: unknown) =>
{
  console.error(error);
  throw error;
});
