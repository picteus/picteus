import {
  type AiModelImageGenerationSpecification,
  type ApiHelper,
  boolean,
  createUiContainer,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  type GenerationInputSlotRole,
  GenerationParameterRole,
  type GenerationProviderState,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageGenerationContext,
  type ImageGenerationPollResult,
  type ImageGenerationRequest,
  type ImageGenerationResult,
  type ImageGenerationSubmitResult,
  numberUnbounded,
  string,
  StringRepresentation,
  surface,
  SurfaceVariant,
  table,
  tableColumn,
  TableColumnAlign,
  type TableRow,
  TextIntensity,
  type UiContainer,
  type UiElement
} from "@picteus/extension-sdk";

import {
  MAGNIFIC_PROVIDER_NAME,
  MagnificClient,
  MagnificError,
  type MagnificTaskStatus,
  MagnificTaskStatusValue
} from "./magnificClient.js";
import {
  type MagnificDownloadedImage,
  type MagnificModelDescriptor,
  PARAMETER_KEYS
} from "./magnificDescriptorHelpers.js";
import { getMagnificModelDescriptor, RECIPE_UI_FIELDS } from "./magnificModelDescriptors.js";


export class MagnificImageGenerator
{

  private static readonly defaultPollIntervalMilliseconds = 2_000;

  private static readonly submittedAtStateKey = "submittedAt";

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public computeSpecification(modelTechnicalId: string): AiModelImageGenerationSpecification
  {
    const descriptor = getMagnificModelDescriptor(modelTechnicalId);
    const inputSlots = descriptor.inputSlots.length > 0
      ? descriptor.inputSlots.map(slot => ({ ...slot, acceptedAssets: [ ...(slot.acceptedAssets ?? []) ] }))
      : undefined;
    const output = descriptor.output === undefined
      ? undefined
      : {
          ...(descriptor.output.formats === undefined ? {} : { formats: [ ...descriptor.output.formats ] }),
          ...(descriptor.output.maximumCount === undefined ? {} : { maximumCount: descriptor.output.maximumCount })
        };
    const parameters = GenerationApiHelper.withPromptParameter(descriptor.parameters, descriptor.prompt);
    return {
      executionMode: descriptor.executionMode,
      supportsCancel: false,
      ...(inputSlots === undefined ? {} : { inputSlots }),
      ...(output === undefined ? {} : { output }),
      ...(parameters === undefined ? {} : { parameters })
    };
  }

  public async generateImage(
    client: MagnificClient,
    request: ImageGenerationRequest,
    _context: ImageGenerationContext
  ): Promise<ImageGenerationResult>
  {
    const descriptor = getMagnificModelDescriptor(request.aiModel.technicalId);
    if (descriptor.executionMode !== GenerationExecutionMode.Synchronous)
    {
      throw new GenerationError(
        GenerationErrorCode.InvalidParameters,
        `${MAGNIFIC_PROVIDER_NAME} model '${request.aiModel.technicalId}' executes asynchronously and must be invoked via submit/poll.`
      );
    }

    const result = await this.submitImageGeneration(client, request);
    if (result.status !== "completed")
    {
      throw new GenerationError(
        GenerationErrorCode.ProviderError,
        `Synchronous ${MAGNIFIC_PROVIDER_NAME} model '${request.aiModel.technicalId}' did not complete immediately.`
      );
    }

    return {
      outputImageIds: result.outputImageIds,
      usage: result.usage
    };
  }

  public async submitImageGeneration(client: MagnificClient, request: ImageGenerationRequest): Promise<ImageGenerationSubmitResult>
  {
    const descriptor = getMagnificModelDescriptor(request.aiModel.technicalId);
    const slotsByRole = await this.downloadDeclaredSlots(descriptor, request);
    const submittedAt = Date.now();
    const taskStatus = await this.submitDescriptorTask(descriptor, client, request, slotsByRole);

    if (taskStatus.status === MagnificTaskStatusValue.Completed)
    {
      const outputImageIds = await this.storeGeneratedImages(client, request, descriptor, taskStatus);
      return {
        status: "completed",
        outputImageIds,
        usage: { durationMilliseconds: Date.now() - submittedAt }
      };
    }

    if (taskStatus.status === MagnificTaskStatusValue.Failed)
    {
      throw new GenerationError(GenerationErrorCode.ProviderError, `The ${MAGNIFIC_PROVIDER_NAME} task failed immediately after submission.`);
    }

    return {
      status: "submitted",
      providerJobId: taskStatus.taskId,
      providerState: { [MagnificImageGenerator.submittedAtStateKey]: submittedAt },
      pollIntervalMilliseconds: MagnificImageGenerator.defaultPollIntervalMilliseconds,
      progress: { message: `Submitted to ${MAGNIFIC_PROVIDER_NAME} (${taskStatus.rawStatus})` }
    };
  }

  public async pollImageGeneration(
    client: MagnificClient,
    request: ImageGenerationRequest,
    providerJobId: string,
    providerState?: GenerationProviderState
  ): Promise<ImageGenerationPollResult>
  {
    const descriptor = getMagnificModelDescriptor(request.aiModel.technicalId);
    if (descriptor.poll === undefined)
    {
      throw new GenerationError(
        GenerationErrorCode.InvalidParameters,
        `${MAGNIFIC_PROVIDER_NAME} model '${request.aiModel.technicalId}' executes synchronously and does not support polling.`
      );
    }

    let taskStatus: MagnificTaskStatus;
    try
    {
      taskStatus = await descriptor.poll(client, providerJobId);
    }
    catch (error: unknown)
    {
      throw this.toGenerationError(error);
    }

    if (taskStatus.status === MagnificTaskStatusValue.Pending)
    {
      return {
        status: "pending",
        providerState,
        pollIntervalMilliseconds: MagnificImageGenerator.defaultPollIntervalMilliseconds,
        progress: { message: `${MAGNIFIC_PROVIDER_NAME} status: ${taskStatus.rawStatus}` }
      };
    }

    if (taskStatus.status === MagnificTaskStatusValue.Failed)
    {
      return {
        status: "failed",
        error:
          {
            code: GenerationErrorCode.ProviderError,
            message: `The ${MAGNIFIC_PROVIDER_NAME} task failed on the provider.`
          }
      };
    }

    const outputImageIds = await this.storeGeneratedImages(client, request, descriptor, taskStatus);
    const submittedAt = typeof providerState?.[MagnificImageGenerator.submittedAtStateKey] === "number"
      ? providerState[MagnificImageGenerator.submittedAtStateKey] as number
      : undefined;
    return {
      status: "completed",
      outputImageIds,
      usage: submittedAt === undefined ? undefined : { durationMilliseconds: Date.now() - submittedAt }
    };
  }

  public buildRecipeUi(instructions: Record<string, unknown>): UiContainer
  {
    const elements: UiElement[] = [];
    const rows: TableRow[] = [];
    for (const field of RECIPE_UI_FIELDS)
    {
      const value = instructions[field.key];
      const roleOptions = field.role === undefined ? {} : { role: field.role };
      if (field.role === GenerationParameterRole.Prompt && typeof value === "string" && value.trim().length > 0)
      {
        const promptOptions =
          {
            representation: StringRepresentation.multiline,
            modifiers: { copyable: true },
            role: GenerationParameterRole.Prompt
          };
        elements.push(
          surface(
            [ string(value, promptOptions) ],
            { title: "Prompt", variant: SurfaceVariant.plain }
          )
        );
        continue;
      }

      if (typeof value === "string" && value.trim().length > 0)
      {
        rows.push(this.createRecipeRow(
          field.label,
          field.isMultiline === true
            ? string(value, { representation: StringRepresentation.multiline, modifiers: { copyable: true }, ...roleOptions })
            : string(value, field.role === undefined ? undefined : roleOptions)
        ));
      }
      else if (typeof value === "number" && Number.isFinite(value) === true)
      {
        const numberOptions =
          {
            ...(field.unit === undefined ? {} : { unit: field.unit }),
            ...roleOptions
          };
        rows.push(this.createRecipeRow(field.label, numberUnbounded(value, numberOptions)));
      }
      else if (typeof value === "boolean")
      {
        rows.push(this.createRecipeRow(field.label, boolean(value, field.role === undefined ? undefined : roleOptions)));
      }
    }

    if (rows.length > 0)
    {
      const tableOptions =
        {
          isStriped: true,
          columns:
            [
              tableColumn(),
              tableColumn({ align: TableColumnAlign.right })
            ]
        };
      elements.push(
        surface(
          [ table(rows, tableOptions) ],
          { title: "Parameters", variant: SurfaceVariant.outlined }
        )
      );
    }

    return createUiContainer({ elements });
  }

  private async downloadDeclaredSlots(
    descriptor: MagnificModelDescriptor,
    request: ImageGenerationRequest
  ): Promise<Map<GenerationInputSlotRole, readonly MagnificDownloadedImage[]>>
  {
    const slotsByRole = new Map<GenerationInputSlotRole, readonly MagnificDownloadedImage[]>();
    const roles = new Set(descriptor.inputSlots.map(slot => slot.role));

    for (const role of roles)
    {
      const downloadedImages = await this.apiHelper.generation.downloadSlotImages(
        request,
        role,
        { stripMetadata: true }
      );
      slotsByRole.set(role, downloadedImages);
    }

    return slotsByRole;
  }

  private async submitDescriptorTask(
    descriptor: MagnificModelDescriptor,
    client: MagnificClient,
    request: ImageGenerationRequest,
    slotsByRole: ReadonlyMap<GenerationInputSlotRole, readonly MagnificDownloadedImage[]>
  ): Promise<MagnificTaskStatus>
  {
    const parameters = request.parameters ?? {};
    const prompt = this.extractPrompt(parameters);
    try
    {
      return await descriptor.submit({
        client,
        request,
        parameters,
        prompt,
        slotsByRole
      });
    }
    catch (error: unknown)
    {
      throw this.toGenerationError(error);
    }
  }

  private async storeGeneratedImages(
    client: MagnificClient,
    request: ImageGenerationRequest,
    descriptor: MagnificModelDescriptor,
    taskStatus: MagnificTaskStatus
  ): Promise<string[]>
  {
    const inlineImages = taskStatus.generatedImages ?? [];
    const totalOutputCount = inlineImages.length > 0 ? inlineImages.length : taskStatus.generatedUrls.length;
    if (totalOutputCount === 0)
    {
      throw new GenerationError(GenerationErrorCode.ProviderError, `${MAGNIFIC_PROVIDER_NAME} completed the task without returning any generated image.`);
    }

    const repositoryId = await this.apiHelper.generation.resolveTargetRepositoryId(request, {
      shouldPreferSourceRepository: true
    });
    const sourceImageId = this.apiHelper.generation.getPrimarySourceImageId(request);
    const sourceLocation = sourceImageId === undefined
      ? undefined
      : await this.apiHelper.repositories.resolveSourceImageLocation(sourceImageId);
    const relativeDirectoryPath = sourceLocation !== undefined && repositoryId === sourceLocation.repositoryId
      ? sourceLocation.relativeDirectoryPath
      : undefined;

    const modelTag = descriptor.resolveRecipeModelTag(request);
    const outputImageIds: string[] = [];

    for (let imageIndex = 0; imageIndex < totalOutputCount; imageIndex++)
    {
      const url = inlineImages.length > 0 ? undefined : taskStatus.generatedUrls[imageIndex];
      const bytes = inlineImages.length > 0
        ? inlineImages[imageIndex]
        : await client.downloadOutputImage(url as string);
      const recipe = this.apiHelper.generation.buildRecipe(request, {
        modelTags: [ modelTag ],
        url,
        shouldUseInstructionsPrompt: true,
        extraInstructions: { model: modelTag }
      });
      const uiContainer = this.apiHelper.generation.buildRecipeUi(request, {
        shouldIncludeOutputCount: true
      });
      const extraFeatures: ImageFeature[] = [];
      const prompt = this.extractPrompt(request.parameters);
      if (prompt !== undefined)
      {
        extraFeatures.push(
          {
            type: ImageFeatureType.Description,
            format: ImageFeatureFormat.String,
            name: PARAMETER_KEYS.prompt,
            value: prompt
          }
        );
      }

      const nameSuffix = totalOutputCount === 1 ? "" : `-${imageIndex}`;
      const storedImage = await this.apiHelper.repositories.storeImage({
        repositoryId,
        bytes,
        nameWithoutExtension: `${taskStatus.taskId}${nameSuffix}`,
        relativeDirectoryPath,
        parentId: sourceImageId,
        sourceUrl: url,
        generationRequest: request,
        providerJobId: taskStatus.taskId,
        recipe,
        uiContainer,
        withSelfTag: true,
        extraFeatures
      });
      outputImageIds.push(storedImage.id);
    }

    return outputImageIds;
  }

  private extractPrompt(parameters: Record<string, unknown> | undefined): string | undefined
  {
    const rawPrompt = parameters?.[PARAMETER_KEYS.prompt];
    return typeof rawPrompt === "string" && rawPrompt.length > 0 ? rawPrompt : undefined;
  }

  private createRecipeRow(label: string, value: UiElement): TableRow
  {
    return { cells: [ string(label, { modifiers: { intensity: TextIntensity.low } }), value ] };
  }

  private toGenerationError(error: unknown): GenerationError
  {
    if (error instanceof GenerationError)
    {
      return error;
    }
    if (error instanceof MagnificError)
    {
      return new GenerationError(error.code, error.message, { cause: error });
    }
    return new GenerationError(GenerationErrorCode.ProviderError, error instanceof Error ? error.message : String(error), { cause: error });
  }

}
