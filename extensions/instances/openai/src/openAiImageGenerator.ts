import {
  type AiModelImageGenerationSpecification,
  AiModelModality,
  type ApiHelper,
  AssetKind,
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
  numberMeter,
  PicteusError,
  type UiContainer
} from "@picteus/extension-sdk";

import {
  type GenerateImageResult,
  OpenAiClient,
  OpenAiError,
  type OpenAiImageBackground,
  type OpenAiImageOutputFormat,
  type OpenAiImageQuality,
  type OpenAiImageSize,
  type OpenAiReferenceImage
} from "./openAiClient.js";


export class OpenAiImageGenerator
{

  private static readonly promptParameterName = "prompt";

  private static readonly sizeParameterName = "size";

  private static readonly qualityParameterName = "quality";

  private static readonly backgroundParameterName = "background";

  private static readonly outputCompressionParameterName = "outputCompression";

  private static readonly referenceImageDownloadOptions =
    {
      format: ImageFormat.Png,
      stripMetadata: true
    } as const;

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public computeSpecification(): AiModelImageGenerationSpecification
  {
    return {
      executionMode: GenerationExecutionMode.Synchronous,
      supportsCancel: true,
      inputSlots: [
        {
          id: "reference",
          label: "Reference images",
          role: GenerationInputSlotRole.Reference,
          minimumCount: 0,
          maximumCount: 16,
          description: "Optional images sent to OpenAI as visual references for editing or inpainting."
        },
        {
          id: "mask",
          label: "Inpainting mask",
          role: GenerationInputSlotRole.Mask,
          minimumCount: 0,
          maximumCount: 1,
          acceptedAssets: [ { kind: AssetKind.Image, formats: [ ImageFormat.Png ] } ],
          description: "Optional transparent PNG mask indicating the region of the reference image to edit."
        }
      ],
      output:
        {
          formats: [ ImageFormat.Png, ImageFormat.Jpeg, ImageFormat.Webp ],
          maximumCount: 10
        },
      parameters:
        {
          type: "object",
          properties:
            {
              [OpenAiImageGenerator.promptParameterName]:
                {
                  type: "string",
                  title: "Prompt",
                  description: "Describe the image to generate or edit.",
                  minLength: 1,
                  maxLength: 32_000,
                  semantics: { role: GenerationParameterRole.Prompt }
                },
              [OpenAiImageGenerator.sizeParameterName]:
                {
                  type: "string",
                  title: "Size",
                  description: "Output image dimensions, or 'auto' to let the model decide.",
                  oneOf:
                    [
                      { const: "auto", title: "Auto" },
                      { const: "1024x1024", title: "1024 × 1024" },
                      { const: "1536x1024", title: "1536 × 1024" },
                      { const: "1024x1536", title: "1024 × 1536" }
                    ],
                  default: "auto",
                  ui: { widget: "radio", inline: true },
                  semantics: { role: GenerationParameterRole.Dimensions }
                },
              [OpenAiImageGenerator.qualityParameterName]:
                {
                  type: "string",
                  title: "Quality",
                  description: "Rendering quality of the generated image.",
                  oneOf:
                    [
                      { const: "auto", title: "Auto" },
                      { const: "low", title: "Low" },
                      { const: "medium", title: "Medium" },
                      { const: "high", title: "High" }
                    ],
                  default: "auto",
                  ui: { widget: "segmented" },
                  semantics: { role: GenerationParameterRole.Quality }
                },
              [OpenAiImageGenerator.backgroundParameterName]:
                {
                  type: "string",
                  title: "Background",
                  description: "Background transparency mode (transparent requires PNG or WebP output).",
                  oneOf:
                    [
                      { const: "auto", title: "Auto" },
                      { const: "opaque", title: "Opaque" },
                      { const: "transparent", title: "Transparent" }
                    ],
                  default: "auto",
                  ui: { widget: "segmented" },
                  semantics: { role: GenerationParameterRole.Background }
                },
              [OpenAiImageGenerator.outputCompressionParameterName]:
                {
                  type: "integer",
                  title: "Output compression",
                  description: "Compression level (0-100) for JPEG and WebP outputs.",
                  minimum: 0,
                  maximum: 100,
                  default: 100,
                  ui: { widget: "range" }
                }
            },
          required:
            [
              OpenAiImageGenerator.promptParameterName,
              OpenAiImageGenerator.sizeParameterName,
              OpenAiImageGenerator.qualityParameterName,
              OpenAiImageGenerator.backgroundParameterName
            ]
        }
    };
  }

  public async generateImage(
    openAiClient: OpenAiClient,
    request: ImageGenerationRequest,
    context: ImageGenerationContext
  ): Promise<ImageGenerationResult>
  {
    const generationHelper = this.apiHelper.generation;
    const model: string = request.aiModel.technicalId;
    const referenceDownloads = await generationHelper.downloadSlotImages(
      request,
      GenerationInputSlotRole.Reference,
      OpenAiImageGenerator.referenceImageDownloadOptions
    );
    const maskDownloads = await generationHelper.downloadSlotImages(
      request,
      GenerationInputSlotRole.Mask,
      OpenAiImageGenerator.referenceImageDownloadOptions
    );

    if ((request.modality === AiModelModality.ImageEditing || request.modality === AiModelModality.ImageInpainting) && referenceDownloads.length === 0)
    {
      throw new GenerationError(GenerationErrorCode.InvalidParameters, "Editing or inpainting an image requires at least one reference image");
    }
    if (maskDownloads.length > 0 && referenceDownloads.length === 0)
    {
      throw new GenerationError(GenerationErrorCode.InvalidParameters, "An inpainting mask requires at least one reference image");
    }
    if (request.modality === AiModelModality.ImageInpainting && maskDownloads.length === 0)
    {
      throw new GenerationError(GenerationErrorCode.InvalidParameters, "Inpainting requires a mask image");
    }

    const prompt = request.parameters[OpenAiImageGenerator.promptParameterName] as string;
    const size = request.parameters[OpenAiImageGenerator.sizeParameterName] as OpenAiImageSize | undefined;
    const quality = request.parameters[OpenAiImageGenerator.qualityParameterName] as OpenAiImageQuality | undefined;
    const background = request.parameters[OpenAiImageGenerator.backgroundParameterName] as OpenAiImageBackground | undefined;
    const outputCompression = request.parameters[OpenAiImageGenerator.outputCompressionParameterName] as number | undefined;
    const outputFormat: OpenAiImageOutputFormat | undefined = this.toOpenAiOutputFormat(request.outputFormat);

    if (background === "transparent" && outputFormat === "jpeg")
    {
      throw new GenerationError(GenerationErrorCode.InvalidParameters, "Transparent background is only supported for PNG and WebP output formats");
    }

    const referenceImages: OpenAiReferenceImage[] = referenceDownloads.map((downloadedImage, imageIndex) =>
      ({
        bytes: downloadedImage.bytes,
        fileName: `reference-${imageIndex + 1}.png`,
        mimeType: "image/png"
      }));
    const maskImage: OpenAiReferenceImage | undefined = maskDownloads.length > 0
      ? { bytes: maskDownloads[0].bytes, fileName: "mask.png", mimeType: "image/png" }
      : undefined;

    await context.reportProgress({ message: `Generating image(s) through the '${model}' model` });
    let result: GenerateImageResult;
    try
    {
      result = await openAiClient.generateImage(
        {
          model,
          prompt,
          referenceImages,
          maskImage,
          outputCount: request.outputCount,
          outputFormat,
          size,
          quality,
          background,
          outputCompression,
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
    const extraInstructions: Record<string, unknown> =
      {
        ...(outputFormat !== undefined ? { outputFormat } : {}),
        ...(request.outputCount > 1 ? { outputCount: request.outputCount } : {})
      };
    const recipe: GenerationRecipe = generationHelper.buildRecipe(
      request,
      {
        modelTags: [ `openai/${model}` ],
        shouldUseInstructionsPrompt: true,
        ...(Object.keys(extraInstructions).length > 0 ? { extraInstructions } : {})
      }
    );
    const uiContainer: UiContainer = generationHelper.buildRecipeUi(
      request,
      {
        outputFormat,
        shouldIncludeOutputCount: true,
        parameterOverrides:
          {
            [OpenAiImageGenerator.outputCompressionParameterName]:
              outputCompression !== undefined && (outputFormat === "jpeg" || outputFormat === "webp")
                ? numberMeter(outputCompression, { minimum: 0, maximum: 100, unit: "%" })
                : undefined
          }
      }
    );
    const outputImageIds: string[] = [];
    for (const generatedImage of result.images)
    {
      const image = await this.apiHelper.repositories.storeImage(
        {
          repositoryId,
          bytes: generatedImage.bytes,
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

  private toOpenAiOutputFormat(outputFormat: ImageFormat | undefined): OpenAiImageOutputFormat | undefined
  {
    switch (outputFormat)
    {
      case ImageFormat.Png:
        return "png";
      case ImageFormat.Jpeg:
        return "jpeg";
      case ImageFormat.Webp:
        return "webp";
      default:
        return undefined;
    }
  }

  private toGenerationError(error: unknown, signal: AbortSignal): GenerationError
  {
    const message: string = PicteusError.extractMessage(error);
    const code: GenerationErrorCode = signal.aborted === true
      ? GenerationErrorCode.Cancelled
      : error instanceof OpenAiError
        ? error.code
        : GenerationErrorCode.ProviderError;
    return new GenerationError(code, message, { cause: error });
  }

}
