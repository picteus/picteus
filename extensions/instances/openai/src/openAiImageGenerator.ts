import {
  type AiModelImageGenerationSpecification,
  AiModelModality,
  type ApiHelper,
  AssetKind,
  createUiContainer,
  dimensions,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  type GenerationRecipe,
  ImageFormat,
  type ImageGenerationContext,
  type ImageGenerationRequest,
  type ImageGenerationResult,
  numberMeter,
  numberUnbounded,
  PicteusError,
  string,
  StringRepresentation,
  table,
  tableColumn,
  TableColumnAlign,
  TableColumnWidthMode,
  tableRow,
  type TableRow,
  TextIntensity,
  TextWeight,
  type UiContainer,
  type UiElement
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

  private static readonly sizeParameterName = "size";

  private static readonly qualityParameterName = "quality";

  private static readonly backgroundParameterName = "background";

  private static readonly outputCompressionParameterName = "outputCompression";

  private static readonly referenceImageDownloadOptions =
    {
      format: ImageFormat.Png,
      stripMetadata: true
    } as const;

  private static readonly labelColumnOptions =
    {
      modifiers: { weight: TextWeight.heavy, intensity: TextIntensity.low }
    } as const;

  private static readonly recipeTableOptions =
    {
      withRowSeparators: true,
      columns:
        [
          tableColumn({ align: TableColumnAlign.left, width: 25, widthMode: TableColumnWidthMode.maximum }),
          tableColumn({ align: TableColumnAlign.left })
        ]
    };

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public computeSpecification(): AiModelImageGenerationSpecification
  {
    return {
      executionMode: GenerationExecutionMode.Synchronous,
      supportsCancel: true,
      prompt: { required: true, maximumLength: 32_000 },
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
              [OpenAiImageGenerator.sizeParameterName]:
                {
                  type: "string",
                  title: "Size",
                  description: "Output image dimensions, or 'auto' to let the model decide.",
                  enum: [ "auto", "1024x1024", "1536x1024", "1024x1536" ],
                  default: "auto",
                  ui: { role: "size" }
                },
              [OpenAiImageGenerator.qualityParameterName]:
                {
                  type: "string",
                  title: "Quality",
                  description: "Rendering quality of the generated image.",
                  enum: [ "auto", "low", "medium", "high" ],
                  default: "auto",
                  ui: { role: "quality" }
                },
              [OpenAiImageGenerator.backgroundParameterName]:
                {
                  type: "string",
                  title: "Background",
                  description: "Background transparency mode (transparent requires PNG or WebP output).",
                  enum: [ "auto", "opaque", "transparent" ],
                  default: "auto"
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
          required: [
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
          prompt: request.prompt!,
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
        aspectRatio: this.computeNumericAspectRatio(size),
        shouldUseInstructionsPrompt: true,
        ...(Object.keys(extraInstructions).length > 0 ? { extraInstructions } : {})
      }
    );
    const uiContainer: UiContainer = this.buildRecipeUi(
      request.prompt!,
      { size, quality, background, outputFormat, outputCompression, outputCount: request.outputCount }
    );
    const outputImageIds: string[] = [];
    for (const generatedImage of result.images)
    {
      const image = await this.apiHelper.repositories.storeImage(
        {
          repositoryId,
          bytes: generatedImage.bytes,
          parentId,
          jobId: request.jobId,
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

  private buildRecipeUi(
    prompt: string,
    options: {
      readonly size?: OpenAiImageSize;
      readonly quality?: OpenAiImageQuality;
      readonly background?: OpenAiImageBackground;
      readonly outputFormat?: OpenAiImageOutputFormat;
      readonly outputCompression?: number;
      readonly outputCount: number;
    }
  ): UiContainer
  {
    const rows: TableRow[] = [
      this.createRecipeRow("Prompt", string(prompt, { representation: StringRepresentation.multiline, modifiers: { copyable: true } }))
    ];

    if (options.size !== undefined)
    {
      const parsedDimensions = this.parseSizeDimensions(options.size);
      const sizeElement: UiElement = parsedDimensions !== undefined
        ? dimensions(parsedDimensions.width, parsedDimensions.height)
        : string(this.capitalizeLabel(options.size));
      rows.push(this.createRecipeRow("Size", sizeElement));
    }

    if (options.quality !== undefined)
    {
      rows.push(this.createRecipeRow("Quality", string(this.capitalizeLabel(options.quality))));
    }

    if (options.background !== undefined)
    {
      rows.push(this.createRecipeRow("Background", string(this.capitalizeLabel(options.background))));
    }

    if (options.outputFormat !== undefined)
    {
      rows.push(this.createRecipeRow("Output format", string(options.outputFormat.toUpperCase())));
    }

    if (options.outputCompression !== undefined && (options.outputFormat === "jpeg" || options.outputFormat === "webp"))
    {
      rows.push(this.createRecipeRow("Output compression", numberMeter(options.outputCompression, { minimum: 0, maximum: 100, unit: "%" })));
    }

    if (options.outputCount > 1)
    {
      rows.push(this.createRecipeRow("Output count", numberUnbounded(options.outputCount)));
    }

    return createUiContainer({ elements: [ table(rows, OpenAiImageGenerator.recipeTableOptions) ] });
  }

  private createRecipeRow(label: string, valueElement: UiElement): TableRow
  {
    return tableRow([ string(label, OpenAiImageGenerator.labelColumnOptions), valueElement ]);
  }

  private capitalizeLabel(value: string): string
  {
    return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
  }

  private parseSizeDimensions(size: OpenAiImageSize | undefined): { readonly width: number; readonly height: number } | undefined
  {
    if (size === undefined || size === "auto")
    {
      return undefined;
    }
    const tokens = size.split("x");
    if (tokens.length !== 2)
    {
      return undefined;
    }
    const width: number = Number.parseFloat(tokens[0]);
    const height: number = Number.parseFloat(tokens[1]);
    if (Number.isFinite(width) === false || Number.isFinite(height) === false || width <= 0 || height <= 0)
    {
      return undefined;
    }
    return { width, height };
  }

  private computeNumericAspectRatio(size: OpenAiImageSize | undefined): number | undefined
  {
    const parsedDimensions = this.parseSizeDimensions(size);
    if (parsedDimensions === undefined)
    {
      return undefined;
    }
    return Number.parseFloat((parsedDimensions.width / parsedDimensions.height).toFixed(4));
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
