import { Buffer } from "node:buffer";

import {
  type AiModelImageGenerationSpecification,
  AiModelModality,
  type ApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  type GenerationRecipe,
  ImageFormat,
  type ImageGenerationContext,
  type ImageGenerationRequest,
  type ImageGenerationResult,
  PicteusError
} from "@picteus/extension-sdk";

import { GeminiClient, GeminiError, type GenerateImageResult, type ReferenceImage } from "./geminiClient.js";


export class GeminiImageGenerator
{

  private static readonly promptParameterName = "prompt";

  private static readonly basePromptDescription = "Describe the image to generate or edit";

  private static readonly aspectRatioParameterName = "aspectRatio";

  private static readonly defaultAspectRatio = "1:1";

  private static readonly supportedAspectRatios: readonly string[] = [
    "1:1",
    "2:3",
    "3:2",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "9:16",
    "16:9",
    "21:9"
  ];

  private static readonly referenceImageDownloadOptions =
    {
      format: ImageFormat.Png,
      edge: 1_024,
      stripMetadata: true
    } as const;

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public computeSpecification(modelId: string, inputTokenLimit?: number): AiModelImageGenerationSpecification
  {
    // We allow up to 14 reference images for Gemini 3 models and up to 3 for earlier generations
    const maximumReferenceImagesCount: number = modelId.startsWith("gemini-3") === true ? 14 : 3;
    const promptDescription: string = inputTokenLimit !== undefined && inputTokenLimit > 0
      ? `${GeminiImageGenerator.basePromptDescription} (input limit: ${inputTokenLimit.toLocaleString("en-US")} tokens, shared with reference images).`
      : `${GeminiImageGenerator.basePromptDescription}.`;
    return {
      executionMode: GenerationExecutionMode.Synchronous,
      supportsCancel: true,
      inputSlots: [
        {
          id: "reference",
          label: "Reference images",
          role: GenerationInputSlotRole.Reference,
          minimumCount: 0,
          maximumCount: maximumReferenceImagesCount,
          description: "The images sent to Gemini as visual references, which turns the generation into an image edition."
        }
      ],
      output: { maximumCount: 1 },
      parameters:
        {
          type: "object",
          properties:
            {
              [GeminiImageGenerator.promptParameterName]:
                {
                  type: "string",
                  title: "Prompt",
                  description: promptDescription,
                  minLength: 1,
                  semantics: { role: GenerationParameterRole.Prompt }
                },
              [GeminiImageGenerator.aspectRatioParameterName]:
                {
                  type: "string",
                  title: "Aspect ratio",
                  description: "The aspect ratio of the generated image.",
                  enum: [ ...GeminiImageGenerator.supportedAspectRatios ],
                  default: GeminiImageGenerator.defaultAspectRatio,
                  ui: { widget: "radio", inline: true },
                  semantics: { role: GenerationParameterRole.AspectRatio }
                }
            },
          required:
            [
              GeminiImageGenerator.promptParameterName,
              GeminiImageGenerator.aspectRatioParameterName
            ]
        }
    };
  }

  public async generateImage(
    geminiClient: GeminiClient,
    request: ImageGenerationRequest,
    context: ImageGenerationContext
  ): Promise<ImageGenerationResult>
  {
    const generationHelper = this.apiHelper.generation;
    const model: string = request.aiModel.technicalId;
    const prompt: string = request.parameters[GeminiImageGenerator.promptParameterName] as string;
    const rawAspectRatio = request.parameters[GeminiImageGenerator.aspectRatioParameterName];
    const aspectRatio: string = typeof rawAspectRatio === "string"
      ? rawAspectRatio
      : GeminiImageGenerator.defaultAspectRatio;

    const downloadedImages = await generationHelper.downloadSlotImages(
      request,
      GenerationInputSlotRole.Reference,
      GeminiImageGenerator.referenceImageDownloadOptions
    );
    if (request.modality === AiModelModality.ImageEditing && downloadedImages.length === 0)
    {
      throw new GenerationError(GenerationErrorCode.InvalidParameters, "Editing an image requires at least one reference image");
    }
    const referenceImages: ReferenceImage[] = downloadedImages.map(downloadedImage =>
      ({
        data: downloadedImage.bytes.toString("base64"),
        mimeType: "image/png"
      }));

    await context.reportProgress({ message: `Generating the image through the '${model}' model` });
    let result: GenerateImageResult;
    try
    {
      result = await geminiClient.generateImage(
        {
          model,
          prompt,
          aspectRatio,
          referenceImages,
          signal: context.signal
        }
      );
    }
    catch (error: unknown)
    {
      throw this.toGenerationError(error, context.signal);
    }

    await context.reportProgress({ message: `Generated ${result.images.length} image(s) in ${result.durationInMilliseconds} ms; storing…` });

    const repositoryId: string = await generationHelper.resolveTargetRepositoryId(request);
    const parentId: string | undefined = generationHelper.getPrimarySourceImageId(request);
    const recipe: GenerationRecipe = generationHelper.buildRecipe(
      request,
      {
        modelTags: [ `google/${model}` ],
        shouldUseInstructionsPrompt: true
      }
    );
    const uiContainer = generationHelper.buildRecipeUi(request);
    const outputImageIds: string[] = [];
    for (const generatedImage of result.images)
    {
      const image = await this.apiHelper.repositories.storeImage(
        {
          repositoryId,
          bytes: Buffer.from(generatedImage.data, "base64"),
          nameWithoutExtension: generatedImage.displayName,
          parentId,
          generationRequest: request,
          recipe,
          uiContainer,
          withSelfTag: true
        }
      );
      outputImageIds.push(image.id);
    }

    return {
      outputImageIds,
      usage:
        {
          durationMilliseconds: result.durationInMilliseconds,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens
        }
    };
  }

  private toGenerationError(error: unknown, signal: AbortSignal): GenerationError
  {
    const message: string = PicteusError.extractMessage(error);
    const code: GenerationErrorCode = signal.aborted === true
      ? GenerationErrorCode.Cancelled
      : error instanceof GeminiError
        ? error.code
        : GenerationErrorCode.ProviderError;
    return new GenerationError(code, message, { cause: error });
  }

}
