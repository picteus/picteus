import {
  type AiModelGenerationInputSlot,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole
} from "@picteus/extension-sdk";

import {
  AspectRatio,
  MagnificOneRequestContentAspectRatioEnum,
  MagnificOneRequestContentModeEnum,
  MagnificOneRequestContentQualityEnum,
  MagnificOneRequestContentResolutionEnum,
  MagnificOneRequestContentTilesEnum,
  RequestContent1AspectRatioEnum,
  type TextToImageApi,
  type Ttif2fRequestContentOutputFormatEnum,
  Ttif2kRequestContentAspectRatioEnum,
  type Ttif2kRequestContentOutputFormatEnum,
  Ttif2kRequestContentResolutionEnum,
  type Ttif2tRequestContentOutputFormatEnum,
  TtifdRequestContentAspectRatioEnum,
  TtifkmRequestContentAspectRatioEnum,
  type TtifkmRequestContentOutputFormatEnum,
  TtifkpRequestContentAspectRatioEnum,
  type TtifkpRequestContentOutputFormatEnum,
  Ttifpv11RequestContentAspectRatioEnum,
  type Ttifpv11RequestContentOutputFormatEnum,
  type Ttigi25EditRequestContent,
  Ttigi25EditRequestContentAspectRatioEnum,
  Ttigi25EditRequestContentBackgroundEnum,
  Ttigi25EditRequestContentModerationEnum,
  Ttigi25EditRequestContentQualityEnum,
  Ttigi25EditRequestContentResolutionEnum,
  Ttigi25EditRequestContentVariantEnum,
  type Ttigi25RequestContent,
  Ttigi25RequestContentAspectRatioEnum,
  Ttigi25RequestContentBackgroundEnum,
  Ttigi25RequestContentModerationEnum,
  Ttigi25RequestContentQualityEnum,
  Ttigi25RequestContentResolutionEnum,
  Ttigi25RequestContentVariantEnum,
  type Ttigi2EditRequestContent,
  Ttigi2EditRequestContentAspectRatioEnum,
  Ttigi2EditRequestContentBackgroundEnum,
  Ttigi2EditRequestContentModerationEnum,
  Ttigi2EditRequestContentQualityEnum,
  Ttigi2EditRequestContentResolutionEnum,
  type Ttigi2RequestContent,
  Ttigi2RequestContentAspectRatioEnum,
  Ttigi2RequestContentBackgroundEnum,
  Ttigi2RequestContentModerationEnum,
  Ttigi2RequestContentQualityEnum,
  Ttigi2RequestContentResolutionEnum,
  TtiIdeogram45RequestAspectRatioEnum,
  TtiIdeogram45RequestMagicPromptEnum,
  TtiIdeogram45RequestQualityEnum,
  TtiIdeogram4RequestAspectRatioEnum,
  TtiIdeogram4RequestMagicPromptEnum,
  TtiIdeogram4RequestRenderingSpeedEnum,
  TtiNanoBanana21RequestAspectRatioEnum,
  TtiNanoBanana21RequestResolutionEnum,
  TtiNanoBanana21RequestThinkingLevelEnum,
  TtiNanoBananaProFlashRequestAspectRatioEnum,
  TtiNanoBananaProFlashRequestResolutionEnum,
  TtiNanoBananaProRequestAspectRatioEnum,
  type TtiNanoBananaProRequestReferenceImagesInner,
  type TtiNanoBananaProRequestReferenceImagesInnerMimeTypeEnum,
  TtiNanoBananaProRequestResolutionEnum,
  TtiQwenImage3ProRequestAspectRatioEnum,
  TtiQwenImage3ProRequestResolutionEnum,
  TtiQwenImage3RequestAspectRatioEnum,
  TtirecraftV41RequestContentAspectRatioEnum,
  TtirecraftV41RequestContentTierEnum,
  TtirecraftV41RequestContentVariantEnum,
  TtirecraftV4ProRequestContentAspectRatioEnum,
  TtirecraftV4RequestContentAspectRatioEnum,
  TtirunwayRequestContentRatioEnum,
  TtisdEditRequestContentAspectRatioEnum,
  TtisdRequestContentAspectRatioEnum,
  Ttisdv45EditRequestContentAspectRatioEnum,
  Ttisdv45RequestContentAspectRatioEnum,
  Ttisdv5lEditRequestContentAspectRatioEnum,
  Ttisdv5lRequestContentAspectRatioEnum,
  Ttisdv5pEditRequestContentAspectRatioEnum,
  Ttisdv5pEditRequestContentResolutionEnum,
  Ttisdv5pEditRequestContentThinkingLevelEnum,
  Ttisdv5pRequestContentAspectRatioEnum,
  Ttisdv5pRequestContentResolutionEnum,
  Ttisdv5pRequestContentThinkingLevelEnum,
  TtiziRequestContentImageSizeEnum,
  type TtiziRequestContentOutputFormatEnum
} from "./generated";
import { MagnificModelTechnicalId, type MagnificRawTaskResponse } from "./magnificClient.js";
import {
  createAspectRatioProperty,
  createBooleanProperty,
  createEnumProperty,
  createIntegerRangeProperty,
  createMagicPromptProperty,
  createNegativePromptProperty,
  createNumberRangeProperty,
  createObjectSchema,
  createRecipeTag,
  createRenderingSpeedProperty,
  createResolutionProperty,
  createSeedProperty,
  createSlot,
  decodeAspectRatioValues,
  getRequiredPrompt,
  getRequiredSlotBase64Images,
  getSlotBase64Images,
  MAGNIFIC_ALL_OUTPUT_FORMATS,
  MAGNIFIC_JPEG_PNG_FORMATS,
  type MagnificModelDescriptor,
  type MagnificOutputSpecification,
  type MagnificSubmitContext,
  mapOutputFormatToMagnificFormat,
  PARAMETER_KEYS,
  readOptionalBoolean,
  readOptionalNumber,
  readOptionalString,
  RECIPE_TAG_PREFIX,
  REFERENCE_IMAGE_REQUIRED_LABEL,
  REFERENCE_SLOT_ID,
  resolveCompactEnumWidget,
  withSemanticRole
} from "./magnificDescriptorHelpers.js";


const AUTO_VALUE = "auto";
const MAXIMUM_MULTI_OUTPUT_COUNT = 4;
const MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY =
  {
    runway: 1_000,
    magnificOne: 2_000,
    seedream: 4_096,
    zImage: 4_096,
    recraft: 10_000,
    ideogram: 10_000,
    qwenImage: 10_000,
    nanoBanana: 12_000,
    gptImage: 32_000
  } as const;

const DESCRIPTIONS =
  {
    guidance: "Prompt guidance scale.",
    guidanceScale: "Prompt adherence strength.",
    promptUpsampling: "Automatically expands the prompt for richer detail.",
    quality: "Rendering quality level.",
    safetyChecker: "Enables NSFW safety filtering.",
    safetyTolerance: "Moderation tolerance from strict (0) to permissive (6).",
    steps: "Number of inference steps.",
    thinkingLevel: "Reasoning depth before rendering.",
    useGoogleSearchTool: "Enables Google Search grounding during generation."
  } as const;

function createReferenceSlot(minimumCount: number, maximumCount: number, description: string): AiModelGenerationInputSlot
{
  return createSlot(REFERENCE_SLOT_ID, "Reference images", GenerationInputSlotRole.Reference, minimumCount, maximumCount, description);
}

function createEditReferenceSlot(familyName: string): AiModelGenerationInputSlot
{
  return createReferenceSlot(1, 5, `Reference images to edit with ${familyName}.`);
}

function createFlux2ReferenceSlot(modelName: string): AiModelGenerationInputSlot
{
  return createReferenceSlot(0, 4, `Optional input images for ${modelName} editing or conditioning.`);
}

function createOptionalReferenceSlot(modelName: string): AiModelGenerationInputSlot
{
  return createReferenceSlot(0, 4, `Optional reference images for ${modelName}.`);
}

function createUploadedReferenceSlot(modelName: string): AiModelGenerationInputSlot
{
  return createReferenceSlot(0, 4, `Optional reference images uploaded automatically for ${modelName}.`);
}

function createQualityProperty(values: readonly string[], defaultValue: string): Record<string, unknown>
{
  return createEnumProperty("Quality", DESCRIPTIONS.quality, values, defaultValue, {
    widget: resolveCompactEnumWidget(values),
    role: GenerationParameterRole.Quality
  });
}

function createThinkingLevelProperty(values: readonly string[], defaultValue = values[0]): Record<string, unknown>
{
  return createEnumProperty("Thinking level", DESCRIPTIONS.thinkingLevel, values, defaultValue, { widget: "segmented" });
}

function createSafetyCheckerProperty(): Record<string, unknown>
{
  return createBooleanProperty("Safety checker", DESCRIPTIONS.safetyChecker, true);
}

function createSafetyToleranceProperty(): Record<string, unknown>
{
  return createIntegerRangeProperty("Safety tolerance", DESCRIPTIONS.safetyTolerance, 0, 6, 2, GenerationParameterRole.SafetyTolerance);
}

function createPromptUpsamplingProperty(): Record<string, unknown>
{
  return withSemanticRole(createBooleanProperty("Prompt upsampling", DESCRIPTIONS.promptUpsampling, false), GenerationParameterRole.PromptEnhancement);
}

function createGoogleSearchProperty(): Record<string, unknown>
{
  return createBooleanProperty("Use Google Search", DESCRIPTIONS.useGoogleSearchTool, false);
}

function createGuidanceScaleProperty(
  maximum = 20,
  defaultValue = 2.5,
  description: string = DESCRIPTIONS.guidanceScale,
  multipleOf = 0.5
): Record<string, unknown>
{
  return createNumberRangeProperty("Guidance scale", description, 0, maximum, defaultValue, GenerationParameterRole.GuidanceScale, multipleOf);
}

function createGuidanceProperty(minimum: number, maximum: number, defaultValue: number): Record<string, unknown>
{
  return createNumberRangeProperty("Guidance", DESCRIPTIONS.guidance, minimum, maximum, defaultValue, GenerationParameterRole.GuidanceScale, 0.5);
}

function createStepsProperty(): Record<string, unknown>
{
  return createIntegerRangeProperty("Steps", DESCRIPTIONS.steps, 1, 50, 28, GenerationParameterRole.InferenceSteps);
}

function createDimensionsProperties(minimumPixels: number): Record<string, Record<string, unknown>>
{
  return {
    [PARAMETER_KEYS.width]: createIntegerRangeProperty("Width", "Output image width in pixels.", minimumPixels, 2048, 1024, GenerationParameterRole.Width),
    [PARAMETER_KEYS.height]: createIntegerRangeProperty("Height", "Output image height in pixels.", minimumPixels, 2048, 1024, GenerationParameterRole.Height)
  };
}

function extractFluxInputImages(
  context: MagnificSubmitContext,
  isRequired: boolean
): {
  readonly inputImage?: string;
  readonly inputImage2?: string;
  readonly inputImage3?: string;
  readonly inputImage4?: string;
}
{
  const images = isRequired === true
    ? getRequiredSlotBase64Images(context, GenerationInputSlotRole.Reference, REFERENCE_IMAGE_REQUIRED_LABEL)
    : getSlotBase64Images(context, GenerationInputSlotRole.Reference);
  return {
    inputImage: images[0],
    inputImage2: images[1],
    inputImage3: images[2],
    inputImage4: images[3]
  };
}

function createAsyncTextToImageDescriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly recipeModelTag: string;
  readonly inputSlots?: readonly AiModelGenerationInputSlot[];
  readonly output?: MagnificOutputSpecification;
  readonly properties?: Record<string, unknown>;
  readonly requiredParameters?: readonly string[];
  readonly isPromptRequired?: boolean;
  readonly maximumPromptLength?: number;
  readonly submitCall: (api: TextToImageApi, context: MagnificSubmitContext) => Promise<MagnificRawTaskResponse>;
  readonly pollCall: (api: TextToImageApi, taskId: string) => Promise<MagnificRawTaskResponse>;
}): MagnificModelDescriptor
{
  return {
    technicalId: options.technicalId,
    executionMode: GenerationExecutionMode.Asynchronous,
    prompt:
      {
        required: options.isPromptRequired ?? true,
        ...(options.maximumPromptLength === undefined ? {} : { maximumLength: options.maximumPromptLength })
      },
    inputSlots: options.inputSlots ?? [],
    ...(options.output === undefined ? {} : { output: options.output }),
    parameters: options.properties === undefined
      ? undefined
      : createObjectSchema(options.properties, options.requiredParameters),
    resolveRecipeModelTag: () => options.recipeModelTag,
    submit: async context => await context.client.executeTextToImageTask(api => options.submitCall(api, context)),
    poll: async (client, taskId) => await client.executeTextToImageTask(api => options.pollCall(api, taskId))
  };
}

function createSeedreamDescriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly modelSlug: string;
  readonly isEdit: boolean;
  readonly aspectRatios: readonly string[];
  readonly hasGuidanceScale?: boolean;
  readonly hasSafetyChecker?: boolean;
  readonly resolutions?: readonly string[];
  readonly thinkingLevels?: readonly string[];
  readonly maximumPromptLength?: number;
  readonly submitCall: (
    api: TextToImageApi,
    payload: {
      readonly prompt: string;
      readonly aspectRatio?: string;
      readonly seed?: number;
      readonly guidanceScale?: number;
      readonly enableSafetyChecker?: boolean;
      readonly resolution?: string;
      readonly thinkingLevel?: string;
      readonly referenceImages?: string[];
    }
  ) => Promise<MagnificRawTaskResponse>;
  readonly pollCall: (api: TextToImageApi, taskId: string) => Promise<MagnificRawTaskResponse>;
}): MagnificModelDescriptor
{
  const properties: Record<string, unknown> =
    {
      [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(options.aspectRatios),
      [PARAMETER_KEYS.seed]: createSeedProperty()
    };
  if (options.hasGuidanceScale === true)
  {
    properties[PARAMETER_KEYS.guidanceScale] = createGuidanceScaleProperty();
  }
  if (options.hasSafetyChecker === true)
  {
    properties[PARAMETER_KEYS.enableSafetyChecker] = createSafetyCheckerProperty();
  }
  if (options.resolutions !== undefined)
  {
    properties[PARAMETER_KEYS.resolution] = createResolutionProperty(options.resolutions);
  }
  if (options.thinkingLevels !== undefined)
  {
    properties[PARAMETER_KEYS.thinkingLevel] = createThinkingLevelProperty(options.thinkingLevels);
  }

  const requiredParameters: string[] =
    [
      PARAMETER_KEYS.aspectRatio,
      ...(options.resolutions !== undefined ? [ PARAMETER_KEYS.resolution ] : [])
    ];

  return createAsyncTextToImageDescriptor({
    technicalId: options.technicalId,
    recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.seedream, options.modelSlug),
    inputSlots: options.isEdit === true ? [ createEditReferenceSlot("Seedream") ] : [],
    maximumPromptLength: options.maximumPromptLength,
    properties,
    requiredParameters,
    submitCall: async (api, context) =>
    {
      const referenceImages = options.isEdit === true
        ? getRequiredSlotBase64Images(context, GenerationInputSlotRole.Reference, REFERENCE_IMAGE_REQUIRED_LABEL)
        : undefined;
      return await options.submitCall(api, {
        prompt: getRequiredPrompt(context),
        aspectRatio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
        seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
        guidanceScale: options.hasGuidanceScale === true ? readOptionalNumber(context.parameters, PARAMETER_KEYS.guidanceScale) : undefined,
        enableSafetyChecker: options.hasSafetyChecker === true ? readOptionalBoolean(context.parameters, PARAMETER_KEYS.enableSafetyChecker) : undefined,
        resolution: options.resolutions !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.resolution) : undefined,
        thinkingLevel: options.thinkingLevels !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.thinkingLevel) : undefined,
        referenceImages
      });
    },
    pollCall: options.pollCall
  });
}

function createGptImageDescriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly modelSlug: string;
  readonly isEdit: boolean;
  readonly variants?: readonly string[];
  readonly resolutions: readonly string[];
  readonly aspectRatios: readonly string[];
  readonly qualities: readonly string[];
  readonly backgrounds: readonly string[];
  readonly moderations: readonly string[];
  readonly submitCall: (
    api: TextToImageApi,
    payload: {
      readonly prompt: string;
      readonly referenceImages?: string[];
      readonly numImages?: number;
      readonly variant?: string;
      readonly resolution?: string;
      readonly aspectRatio?: string;
      readonly quality?: string;
      readonly outputFormat?: string;
      readonly background?: string;
      readonly outputCompression?: number;
      readonly moderation?: string;
    }
  ) => Promise<MagnificRawTaskResponse>;
  readonly pollCall: (api: TextToImageApi, taskId: string) => Promise<MagnificRawTaskResponse>;
}): MagnificModelDescriptor
{
  const properties: Record<string, unknown> = {};
  if (options.variants !== undefined)
  {
    properties[PARAMETER_KEYS.variant] = createEnumProperty("Variant", "GPT Image rendering variant.", options.variants, options.variants[0], { widget: "segmented" });
  }
  properties[PARAMETER_KEYS.aspectRatio] = createAspectRatioProperty(options.aspectRatios);
  properties[PARAMETER_KEYS.resolution] = createResolutionProperty(options.resolutions);
  properties[PARAMETER_KEYS.quality] = createQualityProperty(options.qualities, "high");
  properties[PARAMETER_KEYS.background] = createEnumProperty("Background", "Background transparency mode.", options.backgrounds, AUTO_VALUE, {
    widget: "segmented",
    role: GenerationParameterRole.Background
  });
  properties[PARAMETER_KEYS.outputCompression] = createIntegerRangeProperty("Output compression", "Compression percentage for JPEG/WebP outputs.", 0, 100, 100);
  properties[PARAMETER_KEYS.moderation] = createEnumProperty("Moderation", "Content moderation strictness.", options.moderations, options.moderations[0], { widget: "segmented" });

  return createAsyncTextToImageDescriptor({
    technicalId: options.technicalId,
    recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.openai, options.modelSlug),
    inputSlots: options.isEdit === true ? [ createEditReferenceSlot("GPT Image") ] : [],
    maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.gptImage,
    output: { formats: MAGNIFIC_ALL_OUTPUT_FORMATS, maximumCount: MAXIMUM_MULTI_OUTPUT_COUNT },
    properties,
    requiredParameters: [ PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
    submitCall: async (api, context) =>
    {
      const referenceImages = options.isEdit === true
        ? getRequiredSlotBase64Images(context, GenerationInputSlotRole.Reference, REFERENCE_IMAGE_REQUIRED_LABEL)
        : undefined;
      return await options.submitCall(api, {
        prompt: getRequiredPrompt(context),
        referenceImages,
        numImages: context.request.outputCount > 1 ? context.request.outputCount : undefined,
        variant: options.variants !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.variant) : undefined,
        resolution: readOptionalString(context.parameters, PARAMETER_KEYS.resolution),
        aspectRatio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
        quality: readOptionalString(context.parameters, PARAMETER_KEYS.quality),
        outputFormat: mapOutputFormatToMagnificFormat(context.request.outputFormat),
        background: readOptionalString(context.parameters, PARAMETER_KEYS.background),
        outputCompression: readOptionalNumber(context.parameters, PARAMETER_KEYS.outputCompression),
        moderation: readOptionalString(context.parameters, PARAMETER_KEYS.moderation)
      });
    },
    pollCall: options.pollCall
  });
}

async function uploadNanoBananaReferences(
  context: MagnificSubmitContext
): Promise<TtiNanoBananaProRequestReferenceImagesInner[] | undefined>
{
  const slotImages = context.slotsByRole.get(GenerationInputSlotRole.Reference) ?? [];
  if (slotImages.length === 0)
  {
    return undefined;
  }
  const uploadedReferences: TtiNanoBananaProRequestReferenceImagesInner[] = [];
  for (const image of slotImages)
  {
    const uploaded = await context.client.uploadImage(image.bytes);
    uploadedReferences.push({
      image: uploaded.assetUrl,
      mimeType: uploaded.contentType as TtiNanoBananaProRequestReferenceImagesInnerMimeTypeEnum
    });
  }
  return uploadedReferences;
}

function createFluxKontextProperties(aspectRatios: readonly string[]): Record<string, unknown>
{
  return {
    [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(aspectRatios),
    [PARAMETER_KEYS.guidance]: createGuidanceProperty(1, 20, 3.5),
    [PARAMETER_KEYS.steps]: createStepsProperty(),
    [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty(),
    [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
    [PARAMETER_KEYS.seed]: createSeedProperty()
  };
}

function createRecraftDescriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly modelSlug: string;
  readonly aspectRatios: readonly string[];
  readonly tiers?: readonly string[];
  readonly variants?: readonly string[];
  readonly submitCall: (
    api: TextToImageApi,
    payload: {
      readonly prompt: string;
      readonly aspectRatio?: string;
      readonly tier?: string;
      readonly variant?: string;
      readonly enhancePrompt?: boolean;
    }
  ) => Promise<MagnificRawTaskResponse>;
  readonly pollCall: (api: TextToImageApi, taskId: string) => Promise<MagnificRawTaskResponse>;
}): MagnificModelDescriptor
{
  const properties: Record<string, unknown> =
    {
      [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(options.aspectRatios),
      [PARAMETER_KEYS.enhancePrompt]: withSemanticRole(
        createBooleanProperty("Enhance prompt", "Automatically enhances the prompt before rendering.", false),
        GenerationParameterRole.PromptEnhancement
      )
    };
  if (options.tiers !== undefined)
  {
    properties[PARAMETER_KEYS.tier] = createEnumProperty("Tier", "Model quality tier.", options.tiers, options.tiers[0], {
      widget: "segmented",
      role: GenerationParameterRole.Quality
    });
  }
  if (options.variants !== undefined)
  {
    properties[PARAMETER_KEYS.variant] = createEnumProperty("Variant", "Recraft rendering variant.", options.variants, options.variants[0], { widget: "segmented" });
  }

  return createAsyncTextToImageDescriptor({
    technicalId: options.technicalId,
    recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.recraft, options.modelSlug),
    maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.recraft,
    properties,
    requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
    submitCall: async (api, context) => await options.submitCall(api, {
      prompt: getRequiredPrompt(context),
      aspectRatio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
      tier: options.tiers !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.tier) : undefined,
      variant: options.variants !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.variant) : undefined,
      enhancePrompt: readOptionalBoolean(context.parameters, PARAMETER_KEYS.enhancePrompt)
    }),
    pollCall: options.pollCall
  });
}

function createQwenImage3Descriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly modelSlug: string;
  readonly aspectRatios: readonly string[];
  readonly resolutions?: readonly string[];
  readonly submitCall: (
    api: TextToImageApi,
    payload: {
      readonly prompt: string;
      readonly images?: string[];
      readonly aspectRatio?: string;
      readonly resolution?: string;
      readonly negativePrompt?: string;
      readonly seed?: number;
    }
  ) => Promise<MagnificRawTaskResponse>;
  readonly pollCall: (api: TextToImageApi, taskId: string) => Promise<MagnificRawTaskResponse>;
}): MagnificModelDescriptor
{
  const properties: Record<string, unknown> =
    {
      [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(options.aspectRatios),
      [PARAMETER_KEYS.negativePrompt]: createNegativePromptProperty(),
      [PARAMETER_KEYS.seed]: createSeedProperty()
    };
  if (options.resolutions !== undefined)
  {
    properties[PARAMETER_KEYS.resolution] = createResolutionProperty(options.resolutions);
  }

  const requiredParameters: string[] =
    [
      PARAMETER_KEYS.aspectRatio,
      ...(options.resolutions !== undefined ? [ PARAMETER_KEYS.resolution ] : [])
    ];

  return createAsyncTextToImageDescriptor({
    technicalId: options.technicalId,
    recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.qwen, options.modelSlug),
    maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.qwenImage,
    inputSlots: [ createReferenceSlot(0, 4, "Optional reference images for editing or guidance.") ],
    properties,
    requiredParameters,
    submitCall: async (api, context) =>
    {
      const images = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
      return await options.submitCall(api, {
        prompt: getRequiredPrompt(context),
        images: images.length > 0 ? images : undefined,
        aspectRatio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
        resolution: options.resolutions !== undefined ? readOptionalString(context.parameters, PARAMETER_KEYS.resolution) : undefined,
        negativePrompt: readOptionalString(context.parameters, PARAMETER_KEYS.negativePrompt),
        seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
      });
    },
    pollCall: options.pollCall
  });
}

export function createTextToImageModelDescriptors(): readonly MagnificModelDescriptor[]
{
  return [
    // Magnific One
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.MagnificOne,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.magnific, "magnific-one"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.magnificOne,
      inputSlots: [ createReferenceSlot(0, 4, "Optional reference images guiding the style and art direction.") ],
      properties:
        {
          [PARAMETER_KEYS.mode]: createEnumProperty("Mode", "Quality produces one finished image; draft produces a sheet of quick variations.", Object.values(MagnificOneRequestContentModeEnum), MagnificOneRequestContentModeEnum.Quality, { widget: "segmented" }),
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(MagnificOneRequestContentAspectRatioEnum)), "1:1"),
          [PARAMETER_KEYS.quality]: createQualityProperty(Object.values(MagnificOneRequestContentQualityEnum), MagnificOneRequestContentQualityEnum.High),
          [PARAMETER_KEYS.resolution]: createResolutionProperty(Object.values(MagnificOneRequestContentResolutionEnum), MagnificOneRequestContentResolutionEnum._2k),
          [PARAMETER_KEYS.tiles]: createEnumProperty("Tiles", "Number of variations returned in draft mode.", Object.values(MagnificOneRequestContentTilesEnum), MagnificOneRequestContentTilesEnum.NUMBER_8, { widget: "segmented" })
        },
      requiredParameters: [ PARAMETER_KEYS.mode, PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
      submitCall: async (api, context) =>
      {
        const referenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
        const mode = readOptionalString<MagnificOneRequestContentModeEnum>(context.parameters, PARAMETER_KEYS.mode);
        const tilesValue = readOptionalNumber(context.parameters, PARAMETER_KEYS.tiles);
        return await api.createImageFromTextMagnificOne({
          magnificOneRequestContent:
            {
              prompt: getRequiredPrompt(context),
              mode,
              aspectRatio: readOptionalString<MagnificOneRequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
              quality: mode === MagnificOneRequestContentModeEnum.Draft ? undefined : readOptionalString<MagnificOneRequestContentQualityEnum>(context.parameters, PARAMETER_KEYS.quality),
              resolution: mode === MagnificOneRequestContentModeEnum.Draft ? undefined : readOptionalString<MagnificOneRequestContentResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution),
              tiles: mode === MagnificOneRequestContentModeEnum.Draft ? tilesValue as MagnificOneRequestContentTilesEnum | undefined : undefined,
              referenceImages: referenceImages.length > 0 ? referenceImages : undefined
            }
        });
      },
      pollCall: async (api, taskId) => await api.getMagnificOneTaskStatus({ taskId })
    }),

    // Flux 2 & Flux Kontext & Flux Classic family
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Flux2Pro,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-2-pro"),
      inputSlots: [ createFlux2ReferenceSlot("Flux 2 Pro") ],
      properties:
        {
          ...createDimensionsProperties(256),
          [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.width, PARAMETER_KEYS.height ],
      submitCall: async (api, context) => await api.createImageFlux2Pro({
        ttif2pRequestContent:
          {
            prompt: getRequiredPrompt(context),
            width: readOptionalNumber(context.parameters, PARAMETER_KEYS.width),
            height: readOptionalNumber(context.parameters, PARAMETER_KEYS.height),
            promptUpsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
            ...extractFluxInputImages(context, false)
          }
      }),
      pollCall: async (api, taskId) => await api.getFlux2ProTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Flux2Flex,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-2-flex"),
      inputSlots: [ createFlux2ReferenceSlot("Flux 2 Flex") ],
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties:
        {
          ...createDimensionsProperties(256),
          [PARAMETER_KEYS.guidance]: createGuidanceProperty(1.5, 10, 4.5),
          [PARAMETER_KEYS.steps]: createStepsProperty(),
          [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty(),
          [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.width, PARAMETER_KEYS.height ],
      submitCall: async (api, context) => await api.createImageFlux2Flex({
        ttif2fRequestContent:
          {
            prompt: getRequiredPrompt(context),
            width: readOptionalNumber(context.parameters, PARAMETER_KEYS.width),
            height: readOptionalNumber(context.parameters, PARAMETER_KEYS.height),
            guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
            steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
            safetyTolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
            outputFormat: mapOutputFormatToMagnificFormat<Ttif2fRequestContentOutputFormatEnum>(context.request.outputFormat),
            promptUpsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
            ...extractFluxInputImages(context, false)
          }
      }),
      pollCall: async (api, taskId) => await api.getFlux2FlexTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Flux2Klein,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-2-klein"),
      inputSlots: [ createFlux2ReferenceSlot("Flux 2 Klein") ],
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(Object.values(Ttif2kRequestContentAspectRatioEnum), Ttif2kRequestContentAspectRatioEnum.Square11),
          [PARAMETER_KEYS.resolution]: createResolutionProperty(Object.values(Ttif2kRequestContentResolutionEnum), Ttif2kRequestContentResolutionEnum._1k),
          [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
      submitCall: async (api, context) => await api.createImageFlux2Klein({
        ttif2kRequestContent:
          {
            prompt: getRequiredPrompt(context),
            aspectRatio: readOptionalString<Ttif2kRequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            resolution: readOptionalString<Ttif2kRequestContentResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution),
            safetyTolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
            outputFormat: mapOutputFormatToMagnificFormat<Ttif2kRequestContentOutputFormatEnum>(context.request.outputFormat),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
            ...extractFluxInputImages(context, false)
          }
      }),
      pollCall: async (api, taskId) => await api.getFlux2KleinTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Flux2Turbo,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-2-turbo"),
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties:
        {
          ...createDimensionsProperties(512),
          [PARAMETER_KEYS.guidanceScale]: createGuidanceScaleProperty(),
          [PARAMETER_KEYS.enableSafetyChecker]: createSafetyCheckerProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.width, PARAMETER_KEYS.height ],
      submitCall: async (api, context) =>
      {
        const width = readOptionalNumber(context.parameters, PARAMETER_KEYS.width);
        const height = readOptionalNumber(context.parameters, PARAMETER_KEYS.height);
        return await api.createImageFlux2Turbo({
          ttif2tRequestContent:
            {
              prompt: getRequiredPrompt(context),
              guidanceScale: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidanceScale),
              imageSize: width !== undefined || height !== undefined ? { width, height } : undefined,
              outputFormat: mapOutputFormatToMagnificFormat<Ttif2tRequestContentOutputFormatEnum>(context.request.outputFormat),
              enableSafetyChecker: readOptionalBoolean(context.parameters, PARAMETER_KEYS.enableSafetyChecker),
              seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
            }
        });
      },
      pollCall: async (api, taskId) => await api.getFlux2TurboTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.FluxKontextPro,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-kontext-pro"),
      inputSlots: [ createReferenceSlot(0, 1, "Optional input image for context-aware editing.") ],
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties: createFluxKontextProperties(Object.values(TtifkpRequestContentAspectRatioEnum)),
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) =>
      {
        const { inputImage } = extractFluxInputImages(context, false);
        return await api.createImageFromTextFluxKontextPro({
          ttifkpRequestContent:
            {
              prompt: getRequiredPrompt(context),
              inputImage,
              aspectRatio: readOptionalString<TtifkpRequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
              guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
              steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
              safetyTolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
              outputFormat: mapOutputFormatToMagnificFormat<TtifkpRequestContentOutputFormatEnum>(context.request.outputFormat),
              promptUpsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
              seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
            }
        });
      },
      pollCall: async (api, taskId) => await api.getFluxKontextProTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.FluxKontextMax,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-kontext-max"),
      inputSlots: [ createReferenceSlot(1, 4, "Input images for Flux Kontext Max editing.") ],
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties: createFluxKontextProperties(Object.values(TtifkmRequestContentAspectRatioEnum)),
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) =>
      {
        const inputs = extractFluxInputImages(context, true);
        return await api.createImageFromTextFluxKontextMax({
          ttifkmRequestContent:
            {
              prompt: getRequiredPrompt(context),
              inputImage: inputs.inputImage as string,
              inputImage2: inputs.inputImage2,
              inputImage3: inputs.inputImage3,
              inputImage4: inputs.inputImage4,
              aspectRatio: readOptionalString<TtifkmRequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
              guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
              steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
              safetyTolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
              outputFormat: mapOutputFormatToMagnificFormat<TtifkmRequestContentOutputFormatEnum>(context.request.outputFormat),
              promptUpsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
              seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
            }
        });
      },
      pollCall: async (api, taskId) => await api.getFluxKontextMaxTask({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.FluxProV11,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-pro-v1-1"),
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(Object.values(Ttifpv11RequestContentAspectRatioEnum), Ttifpv11RequestContentAspectRatioEnum.Square11),
          [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty(),
          [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) => await api.createImageFromTextFluxProV11({
        ttifpv11RequestContent:
          {
            prompt: getRequiredPrompt(context),
            aspectRatio: readOptionalString<Ttifpv11RequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            safetyTolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
            outputFormat: mapOutputFormatToMagnificFormat<Ttifpv11RequestContentOutputFormatEnum>(context.request.outputFormat),
            promptUpsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.v1AiTextToImageFluxProV11TaskIdGet({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.FluxDev,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "flux-dev"),
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(Object.values(TtifdRequestContentAspectRatioEnum), TtifdRequestContentAspectRatioEnum.Square11),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) => await api.createImageFromTextFlux({
        ttifdRequestContent:
          {
            prompt: getRequiredPrompt(context),
            aspectRatio: readOptionalString<TtifdRequestContentAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.v1AiTextToImageFluxDevTaskIdGet({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Hyperflux,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.magnific, "hyperflux"),
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(Object.values(RequestContent1AspectRatioEnum), RequestContent1AspectRatioEnum.Square11),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) => await api.v1AiTextToImageHyperfluxPost({
        requestContent1:
          {
            prompt: getRequiredPrompt(context),
            aspectRatio: readOptionalString<RequestContent1AspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.v1AiTextToImageHyperfluxTaskIdGet({ taskId })
    }),

    // Seedream family (4 T2I + 4 dedicated Edit models)
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV4,
      modelSlug: "v4",
      isEdit: false,
      aspectRatios: Object.values(TtisdRequestContentAspectRatioEnum),
      hasGuidanceScale: true,
      submitCall: async (api, payload) => await api.createImageFromTextSeedreamV4({
        ttisdRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as TtisdRequestContentAspectRatioEnum | undefined,
            guidanceScale: payload.guidanceScale,
            seed: payload.seed
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV4TaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV4Edit,
      modelSlug: "v4-edit",
      isEdit: true,
      aspectRatios: Object.values(TtisdEditRequestContentAspectRatioEnum),
      hasGuidanceScale: true,
      submitCall: async (api, payload) => await api.createImageFromTextSeedreamV4Edit({
        ttisdEditRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as TtisdEditRequestContentAspectRatioEnum | undefined,
            guidanceScale: payload.guidanceScale,
            seed: payload.seed,
            referenceImages: payload.referenceImages
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV4EditTaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV45,
      modelSlug: "v4-5",
      isEdit: false,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv45RequestContentAspectRatioEnum),
      hasSafetyChecker: true,
      submitCall: async (api, payload) => await api.createImageFromTextSeedreamV45({
        ttisdv45RequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as Ttisdv45RequestContentAspectRatioEnum | undefined,
            seed: payload.seed,
            enableSafetyChecker: payload.enableSafetyChecker
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV45TaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV45Edit,
      modelSlug: "v4-5-edit",
      isEdit: true,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv45EditRequestContentAspectRatioEnum),
      hasSafetyChecker: true,
      submitCall: async (api, payload) => await api.createImageEditSeedreamV45({
        ttisdv45EditRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as Ttisdv45EditRequestContentAspectRatioEnum | undefined,
            seed: payload.seed,
            enableSafetyChecker: payload.enableSafetyChecker,
            referenceImages: payload.referenceImages ?? []
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV45EditTaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV5Lite,
      modelSlug: "v5-lite",
      isEdit: false,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv5lRequestContentAspectRatioEnum),
      hasSafetyChecker: true,
      submitCall: async (api, payload) => await api.createImageFromTextSeedreamV5Lite({
        ttisdv5lRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as Ttisdv5lRequestContentAspectRatioEnum | undefined,
            seed: payload.seed,
            enableSafetyChecker: payload.enableSafetyChecker
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV5LiteTaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV5LiteEdit,
      modelSlug: "v5-lite-edit",
      isEdit: true,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv5lEditRequestContentAspectRatioEnum),
      hasSafetyChecker: true,
      submitCall: async (api, payload) => await api.createImageEditSeedreamV5Lite({
        ttisdv5lEditRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as Ttisdv5lEditRequestContentAspectRatioEnum | undefined,
            seed: payload.seed,
            enableSafetyChecker: payload.enableSafetyChecker,
            referenceImages: payload.referenceImages ?? []
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV5LiteEditTaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV5Pro,
      modelSlug: "v5-pro",
      isEdit: false,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv5pRequestContentAspectRatioEnum),
      resolutions: Object.values(Ttisdv5pRequestContentResolutionEnum),
      thinkingLevels: Object.values(Ttisdv5pRequestContentThinkingLevelEnum),
      submitCall: async (api, payload) => await api.createImageFromTextSeedreamV5Pro({
        ttisdv5pRequestContent:
          {
            prompt: payload.prompt,
            resolution: payload.resolution as Ttisdv5pRequestContentResolutionEnum | undefined,
            aspectRatio: payload.aspectRatio as Ttisdv5pRequestContentAspectRatioEnum | undefined,
            thinkingLevel: payload.thinkingLevel as Ttisdv5pRequestContentThinkingLevelEnum | undefined,
            seed: payload.seed
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV5ProTaskStatus({ taskId })
    }),
    createSeedreamDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV5ProEdit,
      modelSlug: "v5-pro-edit",
      isEdit: true,
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.seedream,
      aspectRatios: Object.values(Ttisdv5pEditRequestContentAspectRatioEnum),
      resolutions: Object.values(Ttisdv5pEditRequestContentResolutionEnum),
      thinkingLevels: Object.values(Ttisdv5pEditRequestContentThinkingLevelEnum),
      submitCall: async (api, payload) => await api.createImageEditSeedreamV5Pro({
        ttisdv5pEditRequestContent:
          {
            prompt: payload.prompt,
            resolution: payload.resolution as Ttisdv5pEditRequestContentResolutionEnum | undefined,
            aspectRatio: payload.aspectRatio as Ttisdv5pEditRequestContentAspectRatioEnum | undefined,
            thinkingLevel: payload.thinkingLevel as Ttisdv5pEditRequestContentThinkingLevelEnum | undefined,
            seed: payload.seed,
            referenceImages: payload.referenceImages ?? []
          }
      }),
      pollCall: async (api, taskId) => await api.getSeedreamV5ProEditTaskStatus({ taskId })
    }),

    // Nano Banana & Gemini Preview family
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.NanoBananaPro,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.google, "nano-banana-pro"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.nanoBanana,
      inputSlots: [ createUploadedReferenceSlot("Nano Banana Pro") ],
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(TtiNanoBananaProRequestAspectRatioEnum)), AUTO_VALUE),
          [PARAMETER_KEYS.resolution]: createResolutionProperty(Object.values(TtiNanoBananaProRequestResolutionEnum), TtiNanoBananaProRequestResolutionEnum._2K)
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
      submitCall: async (api, context) => await api.createImageFromTextNanoBananaPro({
        ttiNanoBananaProRequest:
          {
            prompt: getRequiredPrompt(context),
            referenceImages: await uploadNanoBananaReferences(context),
            aspectRatio: readOptionalString<TtiNanoBananaProRequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            resolution: readOptionalString<TtiNanoBananaProRequestResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution)
          }
      }),
      pollCall: async (api, taskId) => await api.getNanoBananaProTaskStatus({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.NanoBananaProFlash,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.google, "nano-banana-pro-flash"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.nanoBanana,
      inputSlots: [ createUploadedReferenceSlot("Nano Banana Pro Flash") ],
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(TtiNanoBananaProFlashRequestAspectRatioEnum)), AUTO_VALUE),
          [PARAMETER_KEYS.resolution]: createResolutionProperty(Object.values(TtiNanoBananaProFlashRequestResolutionEnum), TtiNanoBananaProFlashRequestResolutionEnum._2K),
          [PARAMETER_KEYS.useGoogleSearchTool]: createGoogleSearchProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
      submitCall: async (api, context) => await api.createImageFromTextNanoBananaProFlash({
        ttiNanoBananaProFlashRequest:
          {
            prompt: getRequiredPrompt(context),
            referenceImages: await uploadNanoBananaReferences(context),
            aspectRatio: readOptionalString<TtiNanoBananaProFlashRequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            resolution: readOptionalString<TtiNanoBananaProFlashRequestResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution),
            useGoogleSearchTool: readOptionalBoolean(context.parameters, PARAMETER_KEYS.useGoogleSearchTool)
          }
      }),
      pollCall: async (api, taskId) => await api.getNanoBananaProFlashTaskStatus({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.NanoBanana21,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.google, "nano-banana-2-1"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.nanoBanana,
      inputSlots: [ createOptionalReferenceSlot("Nano Banana 2.1") ],
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(TtiNanoBanana21RequestAspectRatioEnum)), AUTO_VALUE),
          [PARAMETER_KEYS.resolution]: createResolutionProperty(Object.values(TtiNanoBanana21RequestResolutionEnum), TtiNanoBanana21RequestResolutionEnum._2K),
          [PARAMETER_KEYS.thinkingLevel]: createThinkingLevelProperty(Object.values(TtiNanoBanana21RequestThinkingLevelEnum), TtiNanoBanana21RequestThinkingLevelEnum.Medium),
          [PARAMETER_KEYS.useGoogleSearchTool]: createGoogleSearchProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio, PARAMETER_KEYS.resolution ],
      submitCall: async (api, context) =>
      {
        const base64References = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
        return await api.createImageFromTextNanoBanana21({
          ttiNanoBanana21Request:
            {
              prompt: getRequiredPrompt(context),
              referenceImages: base64References.length > 0 ? base64References.map(image => ({ image })) : undefined,
              aspectRatio: readOptionalString<TtiNanoBanana21RequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
              resolution: readOptionalString<TtiNanoBanana21RequestResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution),
              thinkingLevel: readOptionalString<TtiNanoBanana21RequestThinkingLevelEnum>(context.parameters, PARAMETER_KEYS.thinkingLevel),
              useGoogleSearchTool: readOptionalBoolean(context.parameters, PARAMETER_KEYS.useGoogleSearchTool)
            }
        });
      },
      pollCall: async (api, taskId) => await api.getNanoBanana21TaskStatus({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Gemini25FlashImagePreview,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.google, "gemini-2-5-flash-image-preview"),
      inputSlots: [ createOptionalReferenceSlot("Gemini 2.5 Flash Image Preview") ],
      submitCall: async (api, context) =>
      {
        const referenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
        return await api.v1AiGemini25FlashImagePreviewPost({
          requestContent8:
            {
              prompt: getRequiredPrompt(context),
              referenceImages: referenceImages.length > 0 ? referenceImages : undefined
            }
        });
      },
      pollCall: async (api, taskId) => await api.v1AiGemini25FlashImagePreviewTaskIdGet({ taskId })
    }),

    // GPT Image family (2 T2I + 2 dedicated Edit models)
    createGptImageDescriptor({
      technicalId: MagnificModelTechnicalId.GptImage2,
      modelSlug: "gpt-image-2",
      isEdit: false,
      resolutions: Object.values(Ttigi2RequestContentResolutionEnum),
      aspectRatios: Object.values(Ttigi2RequestContentAspectRatioEnum),
      qualities: Object.values(Ttigi2RequestContentQualityEnum),
      backgrounds: Object.values(Ttigi2RequestContentBackgroundEnum),
      moderations: Object.values(Ttigi2RequestContentModerationEnum),
      submitCall: async (api, payload) => await api.createImageFromTextGptImage2({
        ttigi2RequestContent: payload as Ttigi2RequestContent
      }),
      pollCall: async (api, taskId) => await api.getGptImage2TaskStatus({ taskId })
    }),
    createGptImageDescriptor({
      technicalId: MagnificModelTechnicalId.GptImage2Edit,
      modelSlug: "gpt-image-2-edit",
      isEdit: true,
      resolutions: Object.values(Ttigi2EditRequestContentResolutionEnum),
      aspectRatios: Object.values(Ttigi2EditRequestContentAspectRatioEnum),
      qualities: Object.values(Ttigi2EditRequestContentQualityEnum),
      backgrounds: Object.values(Ttigi2EditRequestContentBackgroundEnum),
      moderations: Object.values(Ttigi2EditRequestContentModerationEnum),
      submitCall: async (api, payload) => await api.editImageFromTextGptImage2({
        ttigi2EditRequestContent: { ...payload, referenceImages: payload.referenceImages ?? [] } as Ttigi2EditRequestContent
      }),
      pollCall: async (api, taskId) => await api.getGptImage2EditTaskStatus({ taskId })
    }),
    createGptImageDescriptor({
      technicalId: MagnificModelTechnicalId.GptImage25,
      modelSlug: "gpt-image-2-5",
      isEdit: false,
      variants: Object.values(Ttigi25RequestContentVariantEnum),
      resolutions: Object.values(Ttigi25RequestContentResolutionEnum),
      aspectRatios: Object.values(Ttigi25RequestContentAspectRatioEnum),
      qualities: Object.values(Ttigi25RequestContentQualityEnum),
      backgrounds: Object.values(Ttigi25RequestContentBackgroundEnum),
      moderations: Object.values(Ttigi25RequestContentModerationEnum),
      submitCall: async (api, payload) => await api.createImageFromTextGptImage25({
        ttigi25RequestContent: payload as Ttigi25RequestContent
      }),
      pollCall: async (api, taskId) => await api.getGptImage25TaskStatus({ taskId })
    }),
    createGptImageDescriptor({
      technicalId: MagnificModelTechnicalId.GptImage25Edit,
      modelSlug: "gpt-image-2-5-edit",
      isEdit: true,
      variants: Object.values(Ttigi25EditRequestContentVariantEnum),
      resolutions: Object.values(Ttigi25EditRequestContentResolutionEnum),
      aspectRatios: Object.values(Ttigi25EditRequestContentAspectRatioEnum),
      qualities: Object.values(Ttigi25EditRequestContentQualityEnum),
      backgrounds: Object.values(Ttigi25EditRequestContentBackgroundEnum),
      moderations: Object.values(Ttigi25EditRequestContentModerationEnum),
      submitCall: async (api, payload) => await api.editImageFromTextGptImage25({
        ttigi25EditRequestContent: { ...payload, referenceImages: payload.referenceImages ?? [] } as Ttigi25EditRequestContent
      }),
      pollCall: async (api, taskId) => await api.getGptImage25EditTaskStatus({ taskId })
    }),

    // Ideogram family
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Ideogram4,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.ideogram, "4"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.ideogram,
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(TtiIdeogram4RequestAspectRatioEnum)), "1:1"),
          [PARAMETER_KEYS.renderingSpeed]: createRenderingSpeedProperty(
            Object.values(TtiIdeogram4RequestRenderingSpeedEnum),
            TtiIdeogram4RequestRenderingSpeedEnum.Default
          ),
          [PARAMETER_KEYS.magicPrompt]: createMagicPromptProperty(Object.values(TtiIdeogram4RequestMagicPromptEnum), TtiIdeogram4RequestMagicPromptEnum.Auto),
          [PARAMETER_KEYS.negativePrompt]: createNegativePromptProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) => await api.createImageFromTextIdeogram4({
        ttiIdeogram4Request:
          {
            prompt: getRequiredPrompt(context),
            negativePrompt: readOptionalString(context.parameters, PARAMETER_KEYS.negativePrompt),
            aspectRatio: readOptionalString<TtiIdeogram4RequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
            renderingSpeed: readOptionalString<TtiIdeogram4RequestRenderingSpeedEnum>(context.parameters, PARAMETER_KEYS.renderingSpeed),
            magicPrompt: readOptionalString<TtiIdeogram4RequestMagicPromptEnum>(context.parameters, PARAMETER_KEYS.magicPrompt),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.getIdeogram4TaskStatus({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Ideogram45,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.ideogram, "4-5"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.ideogram,
      inputSlots: [ createOptionalReferenceSlot("Ideogram 4.5") ],
      properties:
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(decodeAspectRatioValues(Object.values(TtiIdeogram45RequestAspectRatioEnum)), AUTO_VALUE),
          [PARAMETER_KEYS.quality]: createQualityProperty(Object.values(TtiIdeogram45RequestQualityEnum), TtiIdeogram45RequestQualityEnum.Medium),
          [PARAMETER_KEYS.magicPrompt]: createMagicPromptProperty(Object.values(TtiIdeogram45RequestMagicPromptEnum), TtiIdeogram45RequestMagicPromptEnum.Auto),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.aspectRatio ],
      submitCall: async (api, context) =>
      {
        const images = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
        return await api.createImageFromTextIdeogram45({
          ttiIdeogram45Request:
            {
              prompt: getRequiredPrompt(context),
              images: images.length > 0 ? images : undefined,
              aspectRatio: readOptionalString<TtiIdeogram45RequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
              quality: readOptionalString<TtiIdeogram45RequestQualityEnum>(context.parameters, PARAMETER_KEYS.quality),
              magicPrompt: readOptionalString<TtiIdeogram45RequestMagicPromptEnum>(context.parameters, PARAMETER_KEYS.magicPrompt),
              seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
            }
        });
      },
      pollCall: async (api, taskId) => await api.getIdeogram45TaskStatus({ taskId })
    }),

    // Recraft v4 family
    createRecraftDescriptor({
      technicalId: MagnificModelTechnicalId.RecraftV4,
      modelSlug: "v4",
      aspectRatios: Object.values(TtirecraftV4RequestContentAspectRatioEnum),
      submitCall: async (api, payload) => await api.createImageFromTextRecraftV4({
        ttirecraftV4RequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as TtirecraftV4RequestContentAspectRatioEnum | undefined,
            enhancePrompt: payload.enhancePrompt
          }
      }),
      pollCall: async (api, taskId) => await api.getRecraftV4TaskStatus({ taskId })
    }),
    createRecraftDescriptor({
      technicalId: MagnificModelTechnicalId.RecraftV41,
      modelSlug: "v4-1",
      aspectRatios: Object.values(TtirecraftV41RequestContentAspectRatioEnum),
      tiers: Object.values(TtirecraftV41RequestContentTierEnum),
      variants: Object.values(TtirecraftV41RequestContentVariantEnum),
      submitCall: async (api, payload) => await api.createImageFromTextRecraftV41({
        ttirecraftV41RequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as TtirecraftV41RequestContentAspectRatioEnum | undefined,
            tier: payload.tier as TtirecraftV41RequestContentTierEnum | undefined,
            variant: payload.variant as TtirecraftV41RequestContentVariantEnum | undefined,
            enhancePrompt: payload.enhancePrompt
          }
      }),
      pollCall: async (api, taskId) => await api.getRecraftV41TaskStatus({ taskId })
    }),
    createRecraftDescriptor({
      technicalId: MagnificModelTechnicalId.RecraftV4Pro,
      modelSlug: "v4-pro",
      aspectRatios: Object.values(TtirecraftV4ProRequestContentAspectRatioEnum),
      submitCall: async (api, payload) => await api.createImageFromTextRecraftV4Pro({
        ttirecraftV4ProRequestContent:
          {
            prompt: payload.prompt,
            aspectRatio: payload.aspectRatio as TtirecraftV4ProRequestContentAspectRatioEnum | undefined,
            enhancePrompt: payload.enhancePrompt
          }
      }),
      pollCall: async (api, taskId) => await api.getRecraftV4ProTaskStatus({ taskId })
    }),

    // Qwen Image 3 family
    createQwenImage3Descriptor({
      technicalId: MagnificModelTechnicalId.QwenImage3,
      modelSlug: "image-3",
      aspectRatios: decodeAspectRatioValues(Object.values(TtiQwenImage3RequestAspectRatioEnum)),
      submitCall: async (api, payload) => await api.createQwenImage3({
        ttiQwenImage3Request:
          {
            prompt: payload.prompt,
            images: payload.images,
            aspectRatio: payload.aspectRatio as TtiQwenImage3RequestAspectRatioEnum | undefined,
            negativePrompt: payload.negativePrompt,
            seed: payload.seed
          }
      }),
      pollCall: async (api, taskId) => await api.getQwenImage3TaskStatus({ taskId })
    }),
    createQwenImage3Descriptor({
      technicalId: MagnificModelTechnicalId.QwenImage3Pro,
      modelSlug: "image-3-pro",
      aspectRatios: decodeAspectRatioValues(Object.values(TtiQwenImage3ProRequestAspectRatioEnum)),
      resolutions: Object.values(TtiQwenImage3ProRequestResolutionEnum),
      submitCall: async (api, payload) => await api.createQwenImage3Pro({
        ttiQwenImage3ProRequest:
          {
            prompt: payload.prompt,
            images: payload.images,
            aspectRatio: payload.aspectRatio as TtiQwenImage3ProRequestAspectRatioEnum | undefined,
            resolution: payload.resolution as TtiQwenImage3ProRequestResolutionEnum | undefined,
            negativePrompt: payload.negativePrompt,
            seed: payload.seed
          }
      }),
      pollCall: async (api, taskId) => await api.getQwenImage3ProTaskStatus({ taskId })
    }),

    // Standalone models (Runway, Z-Image, Classic Fast)
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.Runway,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.runway, "text-to-image"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.runway,
      properties:
        {
          [PARAMETER_KEYS.ratio]: createEnumProperty(
            "Ratio",
            "Output resolution ratio.",
            Object.values(TtirunwayRequestContentRatioEnum),
            TtirunwayRequestContentRatioEnum._10241024,
            { widget: "radio", role: GenerationParameterRole.AspectRatio }
          ),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.ratio ],
      submitCall: async (api, context) => await api.createImageFromTextRunway({
        ttirunwayRequestContent:
          {
            prompt: getRequiredPrompt(context),
            ratio: readOptionalString<TtirunwayRequestContentRatioEnum>(context.parameters, PARAMETER_KEYS.ratio) ?? TtirunwayRequestContentRatioEnum._10241024,
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.getRunwayTextToImageTaskStatus({ taskId })
    }),
    createAsyncTextToImageDescriptor({
      technicalId: MagnificModelTechnicalId.ZImage,
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.magnific, "z-image"),
      maximumPromptLength: MAXIMUM_PROMPT_LENGTH_BY_MODEL_FAMILY.zImage,
      output: { formats: MAGNIFIC_JPEG_PNG_FORMATS },
      properties:
        {
          [PARAMETER_KEYS.imageSize]: createEnumProperty(
            "Image size",
            "Output image size preset.",
            Object.values(TtiziRequestContentImageSizeEnum),
            TtiziRequestContentImageSizeEnum.SquareHd,
            { widget: "radio", role: GenerationParameterRole.AspectRatio }
          ),
          [PARAMETER_KEYS.numInferenceSteps]: createIntegerRangeProperty("Inference steps", "Number of denoising inference steps.", 1, 50, 8, GenerationParameterRole.InferenceSteps),
          [PARAMETER_KEYS.enableSafetyChecker]: createSafetyCheckerProperty(),
          [PARAMETER_KEYS.seed]: createSeedProperty()
        },
      requiredParameters: [ PARAMETER_KEYS.imageSize ],
      submitCall: async (api, context) => await api.createImageFromTextZImage({
        ttiziRequestContent:
          {
            prompt: getRequiredPrompt(context),
            imageSize: readOptionalString<TtiziRequestContentImageSizeEnum>(context.parameters, PARAMETER_KEYS.imageSize),
            numInferenceSteps: readOptionalNumber(context.parameters, PARAMETER_KEYS.numInferenceSteps),
            outputFormat: mapOutputFormatToMagnificFormat<TtiziRequestContentOutputFormatEnum>(context.request.outputFormat),
            enableSafetyChecker: readOptionalBoolean(context.parameters, PARAMETER_KEYS.enableSafetyChecker),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
          }
      }),
      pollCall: async (api, taskId) => await api.getZImageTaskStatus({ taskId })
    }),
    {
      technicalId: MagnificModelTechnicalId.ClassicFast,
      executionMode: GenerationExecutionMode.Synchronous,
      prompt: { required: true },
      inputSlots: [],
      output: { maximumCount: MAXIMUM_MULTI_OUTPUT_COUNT },
      parameters: createObjectSchema(
        {
          [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(Object.values(AspectRatio), AspectRatio.Square11),
          [PARAMETER_KEYS.negativePrompt]: createNegativePromptProperty(),
          [PARAMETER_KEYS.guidanceScale]: createGuidanceScaleProperty(2, 1, "Prompt fidelity from 0.0 to 2.0.", 0.25),
          [PARAMETER_KEYS.seed]: createSeedProperty(),
          [PARAMETER_KEYS.filterNsfw]: createBooleanProperty("Filter NSFW", "Enables NSFW content filtering.", true)
        },
        [ PARAMETER_KEYS.aspectRatio ]
      ),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "classic-fast"),
      submit: async context =>
      {
        const aspectRatio = readOptionalString<AspectRatio>(context.parameters, PARAMETER_KEYS.aspectRatio);
        return await context.client.submitClassicFast({
          prompt: getRequiredPrompt(context),
          negativePrompt: readOptionalString(context.parameters, PARAMETER_KEYS.negativePrompt),
          guidanceScale: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidanceScale),
          image: aspectRatio === undefined ? undefined : { size: aspectRatio },
          numImages: context.request.outputCount > 1 ? context.request.outputCount : undefined,
          seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
          filterNsfw: readOptionalBoolean(context.parameters, PARAMETER_KEYS.filterNsfw)
        });
      }
    }
  ];
}
