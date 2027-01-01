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
  type GenerationJobUsage,
  GenerationParameterRole,
  type GenerationProviderState,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageGenerationPollResult,
  type ImageGenerationRequest,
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
  BFL_CREDIT_USD_RATE,
  BFL_PROVIDER_NAME,
  BflClient,
  BflError,
  type BflSubmitResult,
  type BflTaskStatus,
  BflTaskStatusValue
} from "./bflClient.js";
import { type BflDownloadedImage, type BflModelDescriptor, PARAMETER_KEYS } from "./bflDescriptorHelpers.js";
import { getBflModelDescriptor, RECIPE_UI_FIELDS } from "./bflModelDescriptors.js";


const DEFAULT_POLL_INTERVAL_MILLISECONDS = 2_000;
const USD_CURRENCY_CODE = "USD";

const STATE_KEYS =
  {
    pollingUrl: "pollingUrl",
    submittedAt: "submittedAt",
    costCredits: "costCredits",
    inputMegapixels: "inputMegapixels",
    outputMegapixels: "outputMegapixels"
  } as const;

export class BflImageGenerator
{

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public computeSpecification(modelTechnicalId: string): AiModelImageGenerationSpecification
  {
    const descriptor = getBflModelDescriptor(modelTechnicalId);
    const inputSlots = descriptor.inputSlots.length > 0
      ? descriptor.inputSlots.map(slot => ({ ...slot, acceptedAssets: [ ...(slot.acceptedAssets ?? []) ] }))
      : undefined;
    const output =
      {
        maximumCount: 1,
        ...(descriptor.outputFormats === undefined ? {} : { formats: [ ...descriptor.outputFormats ] })
      };

    const parameters = GenerationApiHelper.withPromptParameter(descriptor.parameters, descriptor.prompt);

    return {
      executionMode: GenerationExecutionMode.Asynchronous,
      supportsCancel: false,
      ...(inputSlots === undefined ? {} : { inputSlots }),
      output,
      ...(parameters === undefined ? {} : { parameters })
    };
  }

  public async submitImageGeneration(
    client: BflClient,
    request: ImageGenerationRequest
  ): Promise<ImageGenerationSubmitResult>
  {
    const descriptor = getBflModelDescriptor(request.aiModel.technicalId);
    const slotsByRole = await this.downloadDeclaredSlots(descriptor, request);
    const submittedAt = Date.now();
    const parameters = request.parameters ?? {};
    const prompt = this.extractPrompt(parameters);

    let submission: BflSubmitResult;
    try
    {
      submission = await descriptor.submit({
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

    const providerState: GenerationProviderState =
      {
        [STATE_KEYS.pollingUrl]: submission.pollingUrl,
        [STATE_KEYS.submittedAt]: submittedAt
      };
    if (submission.costCredits !== undefined)
    {
      providerState[STATE_KEYS.costCredits] = submission.costCredits;
    }
    if (submission.inputMegapixels !== undefined)
    {
      providerState[STATE_KEYS.inputMegapixels] = submission.inputMegapixels;
    }
    if (submission.outputMegapixels !== undefined)
    {
      providerState[STATE_KEYS.outputMegapixels] = submission.outputMegapixels;
    }

    return {
      status: "submitted",
      providerJobId: submission.taskId,
      providerState,
      pollIntervalMilliseconds: DEFAULT_POLL_INTERVAL_MILLISECONDS,
      progress: { message: `Submitted to ${BFL_PROVIDER_NAME}` }
    };
  }

  public async pollImageGeneration(
    client: BflClient,
    request: ImageGenerationRequest,
    providerJobId: string,
    providerState?: GenerationProviderState
  ): Promise<ImageGenerationPollResult>
  {
    const descriptor = getBflModelDescriptor(request.aiModel.technicalId);
    const pollingUrl = typeof providerState?.[STATE_KEYS.pollingUrl] === "string"
      ? providerState[STATE_KEYS.pollingUrl] as string
      : undefined;
    if (pollingUrl === undefined || pollingUrl.length === 0)
    {
      throw new GenerationError(
        GenerationErrorCode.Internal,
        `Missing polling URL in provider state for ${BFL_PROVIDER_NAME} job '${providerJobId}'.`
      );
    }

    let taskStatus: BflTaskStatus;
    try
    {
      taskStatus = await client.poll(pollingUrl);
    }
    catch (error: unknown)
    {
      throw this.toGenerationError(error);
    }

    if (taskStatus.status === BflTaskStatusValue.PENDING)
    {
      return {
        status: "pending",
        providerState,
        pollIntervalMilliseconds: DEFAULT_POLL_INTERVAL_MILLISECONDS,
        progress:
          {
            ...(taskStatus.progressPercentage === undefined ? {} : { percentage: taskStatus.progressPercentage }),
            message: `${BFL_PROVIDER_NAME} status: ${taskStatus.rawStatus}`
          }
      };
    }

    if (taskStatus.status === BflTaskStatusValue.FAILED)
    {
      return {
        status: "failed",
        error:
          {
            code: taskStatus.failureCode ?? GenerationErrorCode.ProviderError,
            message: taskStatus.failureMessage ?? `${BFL_PROVIDER_NAME} task failed.`
          }
      };
    }

    const storedImageId = await this.storeGeneratedImage(client, request, descriptor, providerJobId, taskStatus);
    return {
      status: "completed",
      outputImageIds: [ storedImageId ],
      usage: this.buildUsage(providerState, taskStatus)
    };
  }

  public buildRecipeUi(instructions: Record<string, unknown>): UiContainer
  {
    const elements: UiElement[] = [];
    const rows: TableRow[] = [];
    for (const field of RECIPE_UI_FIELDS)
    {
      const value = instructions[field.key];
      if (field.role === GenerationParameterRole.Prompt && typeof value === "string" && value.trim().length > 0)
      {
        elements.push(
          surface(
            [
              string(value, {
                representation: StringRepresentation.multiline,
                modifiers: { copyable: true },
                role: GenerationParameterRole.Prompt
              })
            ],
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
            ? string(value, { representation: StringRepresentation.multiline, modifiers: { copyable: true }, ...(field.role === undefined ? {} : { role: field.role }) })
            : string(value, field.role === undefined ? undefined : { role: field.role })
        ));
      }
      else if (typeof value === "number" && Number.isFinite(value) === true)
      {
        rows.push(this.createRecipeRow(
          field.label,
          numberUnbounded(value, {
            ...(field.unit === undefined ? {} : { unit: field.unit }),
            ...(field.role === undefined ? {} : { role: field.role })
          })
        ));
      }
      else if (typeof value === "boolean")
      {
        rows.push(this.createRecipeRow(field.label, boolean(value, field.role === undefined ? undefined : { role: field.role })));
      }
    }

    if (rows.length > 0)
    {
      elements.push(
        surface(
          [
            table(rows, {
              isStriped: true,
              columns:
                [
                  tableColumn(),
                  tableColumn({ align: TableColumnAlign.right })
                ]
            })
          ],
          { title: "Parameters", variant: SurfaceVariant.outlined }
        )
      );
    }

    return createUiContainer({ elements });
  }

  private async downloadDeclaredSlots(
    descriptor: BflModelDescriptor,
    request: ImageGenerationRequest
  ): Promise<Map<GenerationInputSlotRole, readonly BflDownloadedImage[]>>
  {
    const slotsByRole = new Map<GenerationInputSlotRole, readonly BflDownloadedImage[]>();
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

  private async storeGeneratedImage(
    client: BflClient,
    request: ImageGenerationRequest,
    descriptor: BflModelDescriptor,
    providerJobId: string,
    taskStatus: BflTaskStatus
  ): Promise<string>
  {
    if (taskStatus.sampleUrl === undefined || taskStatus.sampleUrl.length === 0)
    {
      throw new GenerationError(
        GenerationErrorCode.ProviderError,
        `${BFL_PROVIDER_NAME} completed the task without returning a delivery image URL.`
      );
    }

    let bytes: Buffer;
    try
    {
      bytes = await client.downloadOutputImage(taskStatus.sampleUrl);
    }
    catch (error: unknown)
    {
      throw this.toGenerationError(error);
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

    const extraInstructions: Record<string, unknown> =
      {
        model: descriptor.recipeModelTag,
        ...(taskStatus.upsampledPrompt === undefined ? {} : { [PARAMETER_KEYS.upsampledPrompt]: taskStatus.upsampledPrompt })
      };
    const recipe = this.apiHelper.generation.buildRecipe(request, {
      modelTags: [ descriptor.recipeModelTag ],
      url: taskStatus.sampleUrl,
      shouldUseInstructionsPrompt: true,
      extraInstructions
    });
    const uiContainer = this.apiHelper.generation.buildRecipeUi(request, {
      extraFields: taskStatus.upsampledPrompt === undefined || taskStatus.upsampledPrompt.trim().length === 0
        ? undefined
        : [
          {
            label: "Upsampled prompt",
            element: string(taskStatus.upsampledPrompt, {
              representation: StringRepresentation.multiline,
              modifiers: { copyable: true }
            })
          }
        ]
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

    const storedImage = await this.apiHelper.repositories.storeImage({
      repositoryId,
      bytes,
      nameWithoutExtension: providerJobId,
      relativeDirectoryPath,
      parentId: sourceImageId,
      sourceUrl: taskStatus.sampleUrl,
      generationRequest: request,
      providerJobId,
      recipe,
      uiContainer,
      withSelfTag: true,
      extraFeatures
    });
    return storedImage.id;
  }

  private buildUsage(
    providerState: GenerationProviderState | undefined,
    taskStatus: BflTaskStatus
  ): GenerationJobUsage | undefined
  {
    const submittedAt = this.readStateNumber(providerState, STATE_KEYS.submittedAt);
    const durationMilliseconds = submittedAt === undefined ? undefined : Math.max(0, Date.now() - submittedAt);

    const stateCredits = this.readStateNumber(providerState, STATE_KEYS.costCredits);
    const credits = taskStatus.costCredits ?? stateCredits;
    const cost = credits === undefined ? undefined : Number((credits * BFL_CREDIT_USD_RATE).toFixed(4));

    const details: Record<string, unknown> = {};
    const inputMegapixels = this.readStateNumber(providerState, STATE_KEYS.inputMegapixels);
    if (inputMegapixels !== undefined)
    {
      details[STATE_KEYS.inputMegapixels] = inputMegapixels;
    }
    const outputMegapixels = this.readStateNumber(providerState, STATE_KEYS.outputMegapixels);
    if (outputMegapixels !== undefined)
    {
      details[STATE_KEYS.outputMegapixels] = outputMegapixels;
    }

    if (durationMilliseconds === undefined && credits === undefined && Object.keys(details).length === 0)
    {
      return undefined;
    }

    return {
      ...(durationMilliseconds === undefined ? {} : { durationMilliseconds }),
      ...(credits === undefined ? {} : { credits, cost, currency: USD_CURRENCY_CODE }),
      ...(Object.keys(details).length === 0 ? {} : { details })
    };
  }

  private readStateNumber(
    providerState: GenerationProviderState | undefined,
    key: string
  ): number | undefined
  {
    const value = providerState?.[key];
    return typeof value === "number" && Number.isFinite(value) === true ? value : undefined;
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
    if (error instanceof BflError)
    {
      return new GenerationError(error.code, error.message, { cause: error });
    }
    return new GenerationError(
      GenerationErrorCode.ProviderError,
      error instanceof Error ? error.message : String(error),
      { cause: error }
    );
  }

}
