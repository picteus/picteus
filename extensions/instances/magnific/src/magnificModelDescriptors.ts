import {
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole
} from "@picteus/extension-sdk";

import {
  Flavor,
  FlexibleOptimizedFor,
  ImageUpscaleRequestContentEngineEnum,
  ImageUpscaleRequestContentOptimizedForEnum,
  ImageUpscaleRequestContentScaleFactorEnum,
  MysticRequestAspectRatioEnum,
  MysticRequestEngineEnum,
  MysticRequestModelEnum,
  MysticRequestResolutionEnum,
  OutputFormat1,
  ReimagineFluxRequestAspectRatioEnum,
  ReimagineFluxRequestImaginationEnum,
  RelightRequestStyleEnum,
  RequestContent9MagicPromptEnum,
  RequestContent9RenderingSpeedEnum,
  RequestContent9StyleTypeEnum,
  StyleTransferRequestContentEngineEnum,
  StyleTransferRequestContentFlavorEnum,
  StyleTransferRequestContentPortraitBeautifierEnum,
  StyleTransferRequestContentPortraitStyleEnum
} from "./generated";
import {
  MAGNIFIC_PROVIDER_NAME,
  type MagnificClient,
  MagnificModelTechnicalId,
  MagnificSkinEnhancerMode,
  type MagnificTaskStatus
} from "./magnificClient.js";
import {
  CHARACTER_SLOT_ID,
  CONTROL_SLOT_ID,
  createBooleanProperty,
  createEnumProperty,
  createIntegerRangeProperty,
  createObjectSchema,
  createRecipeTag,
  createSeedProperty,
  createSlot,
  createSourceSlot,
  getOptionalSlotImage,
  getRequiredPrompt,
  getRequiredSlotImage,
  getRequiredSourceImage,
  getSlotBase64Images,
  LIGHTING_SLOT_ID,
  type MagnificDownloadedImage,
  type MagnificModelDescriptor,
  type MagnificRecipeUiField,
  type MagnificSubmitContext,
  MASK_SLOT_ID,
  PARAMETER_KEYS,
  readOptionalBoolean,
  readOptionalNumber,
  readOptionalString,
  RECIPE_TAG_PREFIX,
  STYLE_SLOT_ID,
  toBase64,
  withSemanticRole
} from "./magnificDescriptorHelpers.js";
import { createTextToImageModelDescriptors } from "./magnificTextToImageDescriptors.js";


const DEFAULT_UPSCALE_ENGINE = ImageUpscaleRequestContentEngineEnum.Automatic;
const DEFAULT_SCALE_FACTOR_NUMBER = 2;
const SCALE_FACTOR_BY_NUMBER: ReadonlyMap<number, ImageUpscaleRequestContentScaleFactorEnum> = new Map([
  [ 2, ImageUpscaleRequestContentScaleFactorEnum._2x ],
  [ 4, ImageUpscaleRequestContentScaleFactorEnum._4x ],
  [ 8, ImageUpscaleRequestContentScaleFactorEnum._8x ],
  [ 16, ImageUpscaleRequestContentScaleFactorEnum._16x ]
]);
const DEFAULT_SCALE_FACTOR = ImageUpscaleRequestContentScaleFactorEnum._2x;
const DEFAULT_OPTIMIZED_FOR = ImageUpscaleRequestContentOptimizedForEnum.Standard;
const EXPAND_MODEL_TAG = createRecipeTag(RECIPE_TAG_PREFIX.blackForestLabs, "fluxpro");

// We strip a stray trailing apostrophe present in the generated Mystic aspect ratio enum.
const MYSTIC_ASPECT_RATIOS: readonly string[] = Object.values(MysticRequestAspectRatioEnum).map(value => value.replace(/'$/, ""));

export const RECIPE_UI_FIELDS: readonly MagnificRecipeUiField[] =
  [
    { key: PARAMETER_KEYS.prompt, label: "Prompt", isMultiline: true, role: GenerationParameterRole.Prompt },
    { key: PARAMETER_KEYS.negativePrompt, label: "Negative prompt", isMultiline: true, role: GenerationParameterRole.NegativePrompt },
    { key: PARAMETER_KEYS.mode, label: "Mode" },
    { key: PARAMETER_KEYS.variant, label: "Variant" },
    { key: PARAMETER_KEYS.tier, label: "Tier" },
    { key: PARAMETER_KEYS.engine, label: "Engine" },
    { key: PARAMETER_KEYS.flavor, label: "Flavor" },
    { key: PARAMETER_KEYS.style, label: "Style", role: GenerationParameterRole.Style },
    { key: PARAMETER_KEYS.styleType, label: "Style type", role: GenerationParameterRole.Style },
    { key: PARAMETER_KEYS.aspectRatio, label: "Aspect ratio", role: GenerationParameterRole.AspectRatio },
    { key: PARAMETER_KEYS.ratio, label: "Ratio" },
    { key: PARAMETER_KEYS.imageSize, label: "Image size" },
    { key: PARAMETER_KEYS.resolution, label: "Resolution", role: GenerationParameterRole.Resolution },
    { key: PARAMETER_KEYS.width, label: "Width", unit: "px", role: GenerationParameterRole.Width },
    { key: PARAMETER_KEYS.height, label: "Height", unit: "px", role: GenerationParameterRole.Height },
    { key: PARAMETER_KEYS.quality, label: "Quality", role: GenerationParameterRole.Quality },
    { key: PARAMETER_KEYS.thinkingLevel, label: "Thinking level" },
    { key: PARAMETER_KEYS.background, label: "Background", role: GenerationParameterRole.Background },
    { key: PARAMETER_KEYS.moderation, label: "Moderation" },
    { key: PARAMETER_KEYS.numImages, label: "Number of images" },
    { key: PARAMETER_KEYS.outputCompression, label: "Output compression" },
    { key: PARAMETER_KEYS.tiles, label: "Tiles" },
    { key: PARAMETER_KEYS.scaleFactor, label: "Scale factor", role: GenerationParameterRole.UpscaleFactor },
    { key: PARAMETER_KEYS.optimizedFor, label: "Optimize for" },
    { key: PARAMETER_KEYS.guidance, label: "Guidance", role: GenerationParameterRole.GuidanceScale },
    { key: PARAMETER_KEYS.guidanceScale, label: "Guidance scale", role: GenerationParameterRole.GuidanceScale },
    { key: PARAMETER_KEYS.steps, label: "Steps", role: GenerationParameterRole.InferenceSteps },
    { key: PARAMETER_KEYS.numInferenceSteps, label: "Inference steps", role: GenerationParameterRole.InferenceSteps },
    { key: PARAMETER_KEYS.safetyTolerance, label: "Safety tolerance", role: GenerationParameterRole.SafetyTolerance },
    { key: PARAMETER_KEYS.creativity, label: "Creativity" },
    { key: PARAMETER_KEYS.hdr, label: "HDR" },
    { key: PARAMETER_KEYS.resemblance, label: "Resemblance" },
    { key: PARAMETER_KEYS.fractality, label: "Fractality" },
    { key: PARAMETER_KEYS.sharpen, label: "Sharpen" },
    { key: PARAMETER_KEYS.smartGrain, label: "Smart grain" },
    { key: PARAMETER_KEYS.ultraDetail, label: "Ultra detail" },
    { key: PARAMETER_KEYS.skinDetail, label: "Skin detail" },
    { key: PARAMETER_KEYS.styleStrength, label: "Style strength" },
    { key: PARAMETER_KEYS.structureStrength, label: "Structure strength" },
    { key: PARAMETER_KEYS.lightTransferStrength, label: "Light transfer strength" },
    { key: PARAMETER_KEYS.adherence, label: "Adherence" },
    { key: PARAMETER_KEYS.creativeDetailing, label: "Creative detailing" },
    { key: PARAMETER_KEYS.imagination, label: "Imagination" },
    { key: PARAMETER_KEYS.renderingSpeed, label: "Rendering speed" },
    { key: PARAMETER_KEYS.magicPrompt, label: "Magic prompt" },
    { key: PARAMETER_KEYS.horizontalAngle, label: "Horizontal angle", unit: "°" },
    { key: PARAMETER_KEYS.verticalAngle, label: "Vertical angle", unit: "°" },
    { key: PARAMETER_KEYS.zoom, label: "Zoom" },
    { key: PARAMETER_KEYS.outputFormat, label: "Output format", role: GenerationParameterRole.OutputFormat },
    { key: PARAMETER_KEYS.left, label: "Left", unit: "px" },
    { key: PARAMETER_KEYS.right, label: "Right", unit: "px" },
    { key: PARAMETER_KEYS.top, label: "Top", unit: "px" },
    { key: PARAMETER_KEYS.bottom, label: "Bottom", unit: "px" },
    { key: PARAMETER_KEYS.seed, label: "Seed", role: GenerationParameterRole.Seed },
    { key: PARAMETER_KEYS.promptUpsampling, label: "Prompt upsampling", role: GenerationParameterRole.PromptEnhancement },
    { key: PARAMETER_KEYS.enhancePrompt, label: "Enhance prompt", role: GenerationParameterRole.PromptEnhancement },
    { key: PARAMETER_KEYS.useGoogleSearchTool, label: "Use Google Search" },
    { key: PARAMETER_KEYS.enableSafetyChecker, label: "Safety checker" },
    { key: PARAMETER_KEYS.isPortrait, label: "Portrait" },
    { key: PARAMETER_KEYS.portraitStyle, label: "Portrait style" },
    { key: PARAMETER_KEYS.portraitBeautifier, label: "Portrait beautifier" },
    { key: PARAMETER_KEYS.interpolateFromOriginal, label: "Interpolate from original" },
    { key: PARAMETER_KEYS.changeBackground, label: "Change background" },
    { key: PARAMETER_KEYS.preserveDetails, label: "Preserve details" },
    { key: PARAMETER_KEYS.fixedGeneration, label: "Fixed generation" },
    { key: PARAMETER_KEYS.filterNsfw, label: "Filter NSFW" }
  ];

function createExpandParameters(withSeed: boolean): Record<string, unknown>
{
  const properties: Record<string, unknown> =
    {
      [PARAMETER_KEYS.left]: createIntegerRangeProperty("Left", "Number of pixels to expand on the left.", 0, 2048, 0),
      [PARAMETER_KEYS.right]: createIntegerRangeProperty("Right", "Number of pixels to expand on the right.", 0, 2048, 0),
      [PARAMETER_KEYS.top]: createIntegerRangeProperty("Top", "Number of pixels to expand on the top.", 0, 2048, 0),
      [PARAMETER_KEYS.bottom]: createIntegerRangeProperty("Bottom", "Number of pixels to expand on the bottom.", 0, 2048, 0)
    };
  if (withSeed === true)
  {
    properties[PARAMETER_KEYS.seed] = createSeedProperty();
  }
  return createObjectSchema(properties, [ PARAMETER_KEYS.left, PARAMETER_KEYS.right, PARAMETER_KEYS.top, PARAMETER_KEYS.bottom ]);
}

function createPrecisionUpscaleParameters(isVersion2: boolean): Record<string, unknown>
{
  const properties: Record<string, unknown> =
    {
      [PARAMETER_KEYS.sharpen]: createIntegerRangeProperty("Sharpen", "Image sharpness intensity control.", 0, 100, 7),
      [PARAMETER_KEYS.smartGrain]: createIntegerRangeProperty("Smart grain", "Intelligent grain and texture enhancement.", 0, 100, 7),
      [PARAMETER_KEYS.ultraDetail]: createIntegerRangeProperty("Ultra detail", "Fine detail enhancement level.", 0, 100, 30),
      [PARAMETER_KEYS.filterNsfw]: createBooleanProperty("Filter NSFW", "Enables NSFW content filtering on the output image.", false)
    };
  if (isVersion2 === true)
  {
    properties[PARAMETER_KEYS.flavor] = createEnumProperty("Flavor", "Upscaling style preset.", Object.values(Flavor), Flavor.Sublime, true);
    properties[PARAMETER_KEYS.scaleFactor] = withSemanticRole(
      createIntegerRangeProperty("Scale factor", "Image scaling factor from 2 to 16.", 2, 16, 2),
      GenerationParameterRole.UpscaleFactor
    );
  }
  return createObjectSchema(properties);
}

function buildPrecisionUpscalePayload(
  context: MagnificSubmitContext,
  sourceImage: MagnificDownloadedImage
): {
  readonly image: string;
  readonly sharpen?: number;
  readonly smartGrain?: number;
  readonly ultraDetail?: number;
  readonly filterNsfw?: boolean;
}
{
  return {
    image: toBase64(sourceImage),
    sharpen: readOptionalNumber(context.parameters, PARAMETER_KEYS.sharpen),
    smartGrain: readOptionalNumber(context.parameters, PARAMETER_KEYS.smartGrain),
    ultraDetail: readOptionalNumber(context.parameters, PARAMETER_KEYS.ultraDetail),
    filterNsfw: readOptionalBoolean(context.parameters, PARAMETER_KEYS.filterNsfw)
  };
}

function createExpandDescriptor(options: {
  readonly technicalId: MagnificModelTechnicalId;
  readonly description: string;
  readonly recipeModelTag: string;
  readonly withSeed: boolean;
  readonly submitCall: (
    client: MagnificClient,
    payload: {
      readonly image: string;
      readonly prompt?: string;
      readonly left: number;
      readonly right: number;
      readonly top: number;
      readonly bottom: number;
      readonly seed?: number;
    }
  ) => Promise<MagnificTaskStatus>;
  readonly pollCall: (client: MagnificClient, taskId: string) => Promise<MagnificTaskStatus>;
}): MagnificModelDescriptor
{
  return {
    technicalId: options.technicalId,
    executionMode: GenerationExecutionMode.Asynchronous,
    prompt: { required: false },
    inputSlots: [ createSourceSlot(options.description) ],
    parameters: createExpandParameters(options.withSeed),
    resolveRecipeModelTag: () => options.recipeModelTag,
    submit: async context =>
    {
      const sourceImage = getRequiredSourceImage(context);
      return await options.submitCall(context.client, {
        image: toBase64(sourceImage),
        prompt: context.prompt,
        left: Number(context.parameters[PARAMETER_KEYS.left] ?? 0),
        right: Number(context.parameters[PARAMETER_KEYS.right] ?? 0),
        top: Number(context.parameters[PARAMETER_KEYS.top] ?? 0),
        bottom: Number(context.parameters[PARAMETER_KEYS.bottom] ?? 0),
        seed: options.withSeed === true ? readOptionalNumber(context.parameters, PARAMETER_KEYS.seed) : undefined
      });
    },
    poll: options.pollCall
  };
}

const MODEL_DESCRIPTORS_LIST: readonly MagnificModelDescriptor[] =
  [
    {
      technicalId: MagnificModelTechnicalId.Upscaler,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot(`The image to upscale with ${MAGNIFIC_PROVIDER_NAME}.`) ],
      parameters: createObjectSchema(
        {
          [PARAMETER_KEYS.engine]: createEnumProperty(
            "Engine",
            `The ${MAGNIFIC_PROVIDER_NAME} model engine.`,
            Object.values(ImageUpscaleRequestContentEngineEnum),
            DEFAULT_UPSCALE_ENGINE,
            true
          ),
          [PARAMETER_KEYS.scaleFactor]: withSemanticRole(
            createEnumProperty(
              "Scale factor",
              "Indicates the scale factor of the image. For higher scales, the image will take longer to process.",
              [ ...SCALE_FACTOR_BY_NUMBER.keys() ],
              DEFAULT_SCALE_FACTOR_NUMBER,
              true
            ),
            GenerationParameterRole.UpscaleFactor
          ),
          [PARAMETER_KEYS.optimizedFor]: createEnumProperty(
            "Optimize for",
            "Set the style to optimize the upscale process.",
            Object.values(ImageUpscaleRequestContentOptimizedForEnum),
            DEFAULT_OPTIMIZED_FOR
          ),
          [PARAMETER_KEYS.creativity]: createIntegerRangeProperty("Creativity", "Indicates the AI's creativity.", -10, 10, 0),
          [PARAMETER_KEYS.hdr]: createIntegerRangeProperty("HDR", "Increases or decreases the level of definition and detail.", -10, 10, 0),
          [PARAMETER_KEYS.resemblance]: createIntegerRangeProperty("Resemblance", "Adjusts the level of resemblance to the original image.", -10, 10, 0),
          [PARAMETER_KEYS.fractality]: createIntegerRangeProperty("Fractality", "Controls the strength of the prompt and intricacy per square pixel.", -10, 10, 0)
        },
        [
          PARAMETER_KEYS.engine,
          PARAMETER_KEYS.scaleFactor,
          PARAMETER_KEYS.optimizedFor,
          PARAMETER_KEYS.creativity,
          PARAMETER_KEYS.hdr,
          PARAMETER_KEYS.resemblance,
          PARAMETER_KEYS.fractality
        ]
      ),
      resolveRecipeModelTag: request =>
      {
        const engine = readOptionalString(request.parameters ?? {}, PARAMETER_KEYS.engine) ?? DEFAULT_UPSCALE_ENGINE;
        return createRecipeTag(RECIPE_TAG_PREFIX.magnifik, engine);
      },
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const scaleFactorNumber = readOptionalNumber(context.parameters, PARAMETER_KEYS.scaleFactor);
        return await context.client.submitUpscale({
          image: toBase64(sourceImage),
          prompt: context.prompt,
          engine: readOptionalString<ImageUpscaleRequestContentEngineEnum>(context.parameters, PARAMETER_KEYS.engine) ?? DEFAULT_UPSCALE_ENGINE,
          scaleFactor: (scaleFactorNumber === undefined ? undefined : SCALE_FACTOR_BY_NUMBER.get(scaleFactorNumber)) ?? DEFAULT_SCALE_FACTOR,
          optimizedFor: readOptionalString<ImageUpscaleRequestContentOptimizedForEnum>(context.parameters, PARAMETER_KEYS.optimizedFor) ?? DEFAULT_OPTIMIZED_FOR,
          creativity: Number(context.parameters[PARAMETER_KEYS.creativity] ?? 0),
          hdr: Number(context.parameters[PARAMETER_KEYS.hdr] ?? 0),
          resemblance: Number(context.parameters[PARAMETER_KEYS.resemblance] ?? 0),
          fractality: Number(context.parameters[PARAMETER_KEYS.fractality] ?? 0)
        });
      },
      poll: async (client, taskId) => await client.pollUpscale(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.UpscalerPrecision,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot(`The image to upscale faithfully with ${MAGNIFIC_PROVIDER_NAME} Upscaler Precision.`) ],
      parameters: createPrecisionUpscaleParameters(false),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "upscaler-precision"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        return await context.client.submitUpscalerPrecision(buildPrecisionUpscalePayload(context, sourceImage));
      },
      poll: async (client, taskId) => await client.pollUpscalerPrecision(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.UpscalerPrecisionV2,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot(`The image to upscale faithfully with ${MAGNIFIC_PROVIDER_NAME} Upscaler Precision V2.`) ],
      parameters: createPrecisionUpscaleParameters(true),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "upscaler-precision-v2"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        return await context.client.submitUpscalerPrecisionV2({
          ...buildPrecisionUpscalePayload(context, sourceImage),
          flavor: readOptionalString<Flavor>(context.parameters, PARAMETER_KEYS.flavor),
          scaleFactor: readOptionalNumber(context.parameters, PARAMETER_KEYS.scaleFactor)
        });
      },
      poll: async (client, taskId) => await client.pollUpscalerPrecisionV2(taskId)
    },
    createExpandDescriptor({
      technicalId: MagnificModelTechnicalId.FluxProExpander,
      description: "The image to expand with Flux Pro.",
      recipeModelTag: EXPAND_MODEL_TAG,
      withSeed: false,
      submitCall: async (client, payload) => await client.submitExpand({
        image: payload.image,
        prompt: payload.prompt,
        left: payload.left,
        right: payload.right,
        top: payload.top,
        bottom: payload.bottom
      }),
      pollCall: async (client, taskId) => await client.pollExpand(taskId)
    }),
    createExpandDescriptor({
      technicalId: MagnificModelTechnicalId.IdeogramExpander,
      description: "The image to expand with Ideogram.",
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.ideogram, "expand"),
      withSeed: true,
      submitCall: async (client, payload) => await client.submitExpandIdeogram(payload),
      pollCall: async (client, taskId) => await client.pollExpandIdeogram(taskId)
    }),
    createExpandDescriptor({
      technicalId: MagnificModelTechnicalId.SeedreamV45Expander,
      description: "The image to expand with Seedream v4.5.",
      recipeModelTag: createRecipeTag(RECIPE_TAG_PREFIX.seedream, "v4-5-expand"),
      withSeed: true,
      submitCall: async (client, payload) => await client.submitExpandSeedreamV45(payload),
      pollCall: async (client, taskId) => await client.pollExpandSeedreamV45(taskId)
    }),
    {
      technicalId: MagnificModelTechnicalId.IdeogramImageEdit,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: true },
      inputSlots:
        [
          createSourceSlot("The image to edit with Ideogram."),
          createSlot(MASK_SLOT_ID, "Mask image", GenerationInputSlotRole.Mask, 1, 1, "Black-and-white mask where black pixels mark the region to edit."),
          createSlot(STYLE_SLOT_ID, "Style references", GenerationInputSlotRole.Style, 0, 3, "Optional style reference images."),
          createSlot(CHARACTER_SLOT_ID, "Character references", GenerationInputSlotRole.Character, 0, 3, "Optional character reference images.")
        ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.renderingSpeed]: createEnumProperty(
          "Rendering speed",
          "Controls speed versus rendering quality.",
          Object.values(RequestContent9RenderingSpeedEnum),
          RequestContent9RenderingSpeedEnum.Default,
          true
        ),
        [PARAMETER_KEYS.magicPrompt]: createEnumProperty(
          "Magic prompt",
          "Controls automatic prompt enhancement.",
          Object.values(RequestContent9MagicPromptEnum),
          RequestContent9MagicPromptEnum.Auto,
          true
        ),
        [PARAMETER_KEYS.styleType]: withSemanticRole(
          createEnumProperty(
            "Style type",
            "Visual style preset for the edited region.",
            Object.values(RequestContent9StyleTypeEnum),
            RequestContent9StyleTypeEnum.Auto
          ),
          GenerationParameterRole.Style
        ),
        [PARAMETER_KEYS.seed]: createSeedProperty()
      }),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.ideogram, "image-edit"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const maskImage = getRequiredSlotImage(context, GenerationInputSlotRole.Mask, "A mask image");
        const styleReferenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Style);
        const characterReferenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Character);
        return await context.client.submitIdeogramImageEdit({
          prompt: getRequiredPrompt(context),
          image: toBase64(sourceImage),
          mask: toBase64(maskImage),
          renderingSpeed: readOptionalString<RequestContent9RenderingSpeedEnum>(context.parameters, PARAMETER_KEYS.renderingSpeed),
          magicPrompt: readOptionalString<RequestContent9MagicPromptEnum>(context.parameters, PARAMETER_KEYS.magicPrompt),
          styleType: readOptionalString<RequestContent9StyleTypeEnum>(context.parameters, PARAMETER_KEYS.styleType),
          seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
          styleReferenceImages: styleReferenceImages.length > 0 ? styleReferenceImages : undefined,
          characterReferenceImages: characterReferenceImages.length > 0 ? characterReferenceImages : undefined
        });
      },
      poll: async (client, taskId) => await client.pollIdeogramImageEdit(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.RemoveBackground,
      executionMode: GenerationExecutionMode.Synchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot("The image whose background will be removed.") ],
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "remove-background"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const uploadedImage = await context.client.uploadImage(sourceImage.bytes);
        return await context.client.submitRemoveBackground(uploadedImage.assetUrl);
      }
    },
    {
      technicalId: MagnificModelTechnicalId.ImageRelight,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots:
        [
          createSourceSlot("The image to relight."),
          createSlot(LIGHTING_SLOT_ID, "Lighting reference", GenerationInputSlotRole.Lighting, 0, 1, "Optional reference image to transfer lighting from.")
        ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.lightTransferStrength]: createIntegerRangeProperty("Light transfer strength", "Strength of the applied lighting transfer.", 0, 100, 100),
        [PARAMETER_KEYS.style]: withSemanticRole(
          createEnumProperty("Style", "Visual lighting style preset.", Object.values(RelightRequestStyleEnum), RelightRequestStyleEnum.Standard),
          GenerationParameterRole.Style
        ),
        [PARAMETER_KEYS.interpolateFromOriginal]: createBooleanProperty("Interpolate from original", "Blends the relit output with the original image.", false),
        [PARAMETER_KEYS.changeBackground]: createBooleanProperty("Change background", "Allows modifying the background during relighting.", true),
        [PARAMETER_KEYS.preserveDetails]: createBooleanProperty("Preserve details", "Preserves fine details from the original image.", true)
      }),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "relight"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const lightingImage = getOptionalSlotImage(context, GenerationInputSlotRole.Lighting);
        return await context.client.submitRelight({
          image: toBase64(sourceImage),
          prompt: context.prompt,
          transferLightFromReferenceImage: lightingImage === undefined ? undefined : toBase64(lightingImage),
          lightTransferStrength: readOptionalNumber(context.parameters, PARAMETER_KEYS.lightTransferStrength),
          style: readOptionalString<RelightRequestStyleEnum>(context.parameters, PARAMETER_KEYS.style),
          interpolateFromOriginal: readOptionalBoolean(context.parameters, PARAMETER_KEYS.interpolateFromOriginal),
          changeBackground: readOptionalBoolean(context.parameters, PARAMETER_KEYS.changeBackground),
          preserveDetails: readOptionalBoolean(context.parameters, PARAMETER_KEYS.preserveDetails)
        });
      },
      poll: async (client, taskId) => await client.pollRelight(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.ImageStyleTransfer,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots:
        [
          createSourceSlot("The source image to restyle."),
          createSlot(STYLE_SLOT_ID, "Style reference", GenerationInputSlotRole.Style, 1, 1, "Reference image providing the target visual style.")
        ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.styleStrength]: createIntegerRangeProperty("Style strength", "Intensity of the transferred style.", 0, 100, 100),
        [PARAMETER_KEYS.structureStrength]: createIntegerRangeProperty("Structure strength", "Preservation of the source image structure.", 0, 100, 50),
        [PARAMETER_KEYS.flavor]: createEnumProperty("Flavor", "Style transfer flavor preset.", Object.values(StyleTransferRequestContentFlavorEnum), StyleTransferRequestContentFlavorEnum.Faithful),
        [PARAMETER_KEYS.engine]: createEnumProperty("Engine", `${MAGNIFIC_PROVIDER_NAME} style transfer engine.`, Object.values(StyleTransferRequestContentEngineEnum), StyleTransferRequestContentEngineEnum.Balanced),
        [PARAMETER_KEYS.isPortrait]: createBooleanProperty("Portrait", "Enables portrait-specific styling and beautification options.", false),
        [PARAMETER_KEYS.portraitStyle]: createEnumProperty("Portrait style", "Portrait visual style (applied when Portrait is enabled).", Object.values(StyleTransferRequestContentPortraitStyleEnum), StyleTransferRequestContentPortraitStyleEnum.Standard),
        [PARAMETER_KEYS.portraitBeautifier]: createEnumProperty("Portrait beautifier", "Portrait beautification level (applied when Portrait is enabled).", Object.values(StyleTransferRequestContentPortraitBeautifierEnum), StyleTransferRequestContentPortraitBeautifierEnum.BeautifyFace),
        [PARAMETER_KEYS.fixedGeneration]: createBooleanProperty("Fixed generation", "Produces consistent results when reusing the same settings.", false)
      }),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "style-transfer"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const styleImage = getRequiredSlotImage(context, GenerationInputSlotRole.Style, "A style reference image");
        const isPortrait = readOptionalBoolean(context.parameters, PARAMETER_KEYS.isPortrait);
        return await context.client.submitStyleTransfer({
          image: toBase64(sourceImage),
          referenceImage: toBase64(styleImage),
          prompt: context.prompt,
          styleStrength: readOptionalNumber(context.parameters, PARAMETER_KEYS.styleStrength),
          structureStrength: readOptionalNumber(context.parameters, PARAMETER_KEYS.structureStrength),
          flavor: readOptionalString<StyleTransferRequestContentFlavorEnum>(context.parameters, PARAMETER_KEYS.flavor),
          engine: readOptionalString<StyleTransferRequestContentEngineEnum>(context.parameters, PARAMETER_KEYS.engine),
          isPortrait,
          portraitStyle: isPortrait === true ? readOptionalString<StyleTransferRequestContentPortraitStyleEnum>(context.parameters, PARAMETER_KEYS.portraitStyle) : undefined,
          portraitBeautifier: isPortrait === true ? readOptionalString<StyleTransferRequestContentPortraitBeautifierEnum>(context.parameters, PARAMETER_KEYS.portraitBeautifier) : undefined,
          fixedGeneration: readOptionalBoolean(context.parameters, PARAMETER_KEYS.fixedGeneration)
        });
      },
      poll: async (client, taskId) => await client.pollStyleTransfer(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.ImageChangeCamera,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot("The image whose camera viewpoint will be changed.") ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.horizontalAngle]: createIntegerRangeProperty("Horizontal angle", "Horizontal rotation angle in degrees around the subject.", 0, 360, 0),
        [PARAMETER_KEYS.verticalAngle]: createIntegerRangeProperty("Vertical angle", "Vertical tilt angle in degrees relative to the subject.", -30, 90, 0),
        [PARAMETER_KEYS.zoom]: createIntegerRangeProperty("Zoom", "Camera zoom level from wide shot (0) to close-up (10).", 0, 10, 5),
        [PARAMETER_KEYS.outputFormat]: withSemanticRole(
          createEnumProperty("Output format", "Output image file format.", Object.values(OutputFormat1), OutputFormat1.Png, true),
          GenerationParameterRole.OutputFormat
        ),
        [PARAMETER_KEYS.seed]: createSeedProperty()
      }),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "change-camera"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const uploadedImage = await context.client.uploadImage(sourceImage.bytes);
        return await context.client.submitChangeCamera({
          image: uploadedImage.assetUrl,
          horizontalAngle: readOptionalNumber(context.parameters, PARAMETER_KEYS.horizontalAngle),
          verticalAngle: readOptionalNumber(context.parameters, PARAMETER_KEYS.verticalAngle),
          zoom: readOptionalNumber(context.parameters, PARAMETER_KEYS.zoom),
          outputFormat: readOptionalString<OutputFormat1>(context.parameters, PARAMETER_KEYS.outputFormat),
          seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed)
        });
      },
      poll: async (client, taskId) => await client.pollChangeCamera(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.SkinEnhancer,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot("The portrait image to enhance.") ],
      parameters: createObjectSchema(
        {
          [PARAMETER_KEYS.mode]: createEnumProperty(
            "Mode",
            "Enhancement mode: creative, faithful, or flexible.",
            Object.values(MagnificSkinEnhancerMode),
            MagnificSkinEnhancerMode.Creative,
            true
          ),
          [PARAMETER_KEYS.sharpen]: createIntegerRangeProperty("Sharpen", "Sharpening intensity.", 0, 100, 0),
          [PARAMETER_KEYS.smartGrain]: createIntegerRangeProperty("Smart grain", "Smart grain intensity.", 0, 100, 2),
          [PARAMETER_KEYS.skinDetail]: createIntegerRangeProperty("Skin detail", "Skin texture detail level (used in faithful mode).", 0, 100, 80),
          [PARAMETER_KEYS.optimizedFor]: createEnumProperty(
            "Optimize for",
            "Optimization preset (used in flexible mode).",
            Object.values(FlexibleOptimizedFor),
            FlexibleOptimizedFor.EnhanceSkin
          )
        },
        [ PARAMETER_KEYS.mode ]
      ),
      resolveRecipeModelTag: request =>
      {
        const mode = readOptionalString(request.parameters ?? {}, PARAMETER_KEYS.mode) ?? MagnificSkinEnhancerMode.Creative;
        return createRecipeTag(RECIPE_TAG_PREFIX.magnific, `skin-enhancer-${mode}`);
      },
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        const mode = readOptionalString<MagnificSkinEnhancerMode>(context.parameters, PARAMETER_KEYS.mode) ?? MagnificSkinEnhancerMode.Creative;
        const basePayload =
          {
            image: toBase64(sourceImage),
            sharpen: readOptionalNumber(context.parameters, PARAMETER_KEYS.sharpen),
            smartGrain: readOptionalNumber(context.parameters, PARAMETER_KEYS.smartGrain)
          };
        if (mode === MagnificSkinEnhancerMode.Faithful)
        {
          return await context.client.submitSkinEnhancer(mode, {
            ...basePayload,
            skinDetail: readOptionalNumber(context.parameters, PARAMETER_KEYS.skinDetail)
          });
        }
        if (mode === MagnificSkinEnhancerMode.Flexible)
        {
          return await context.client.submitSkinEnhancer(mode, {
            ...basePayload,
            optimizedFor: readOptionalString<FlexibleOptimizedFor>(context.parameters, PARAMETER_KEYS.optimizedFor)
          });
        }
        return await context.client.submitSkinEnhancer(mode, basePayload);
      },
      poll: async (client, taskId) => await client.pollSkinEnhancer(taskId)
    },
    {
      technicalId: MagnificModelTechnicalId.ReimagineFlux,
      executionMode: GenerationExecutionMode.Synchronous,
      prompt: { required: false },
      inputSlots: [ createSourceSlot("The image to reimagine with Flux.") ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.imagination]: createEnumProperty(
          "Imagination",
          "Creative variation level applied to the source image.",
          Object.values(ReimagineFluxRequestImaginationEnum),
          ReimagineFluxRequestImaginationEnum.Subtle,
          true
        ),
        [PARAMETER_KEYS.aspectRatio]: withSemanticRole(
          createEnumProperty(
            "Aspect ratio",
            "Output aspect ratio.",
            Object.values(ReimagineFluxRequestAspectRatioEnum),
            ReimagineFluxRequestAspectRatioEnum.Original
          ),
          GenerationParameterRole.AspectRatio
        )
      }),
      resolveRecipeModelTag: () => createRecipeTag(RECIPE_TAG_PREFIX.magnific, "reimagine-flux"),
      submit: async context =>
      {
        const sourceImage = getRequiredSourceImage(context);
        return await context.client.submitReimagineFlux({
          image: toBase64(sourceImage),
          prompt: context.prompt,
          imagination: readOptionalString<ReimagineFluxRequestImaginationEnum>(context.parameters, PARAMETER_KEYS.imagination),
          aspectRatio: readOptionalString<ReimagineFluxRequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio)
        });
      }
    },
    {
      technicalId: MagnificModelTechnicalId.Mystic,
      executionMode: GenerationExecutionMode.Asynchronous,
      prompt: { required: true },
      inputSlots:
        [
          createSlot(CONTROL_SLOT_ID, "Structure reference", GenerationInputSlotRole.Control, 0, 1, "Optional structure reference image guiding composition."),
          createSlot(STYLE_SLOT_ID, "Style reference", GenerationInputSlotRole.Style, 0, 1, "Optional style reference image guiding visual aesthetics.")
        ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.model]: createEnumProperty("Model", "Mystic model preset.", Object.values(MysticRequestModelEnum), MysticRequestModelEnum.Realism),
        [PARAMETER_KEYS.resolution]: withSemanticRole(
          createEnumProperty("Resolution", "Output image resolution.", Object.values(MysticRequestResolutionEnum), MysticRequestResolutionEnum._2k, true),
          GenerationParameterRole.Resolution
        ),
        [PARAMETER_KEYS.aspectRatio]: withSemanticRole(
          createEnumProperty("Aspect ratio", "Output image aspect ratio.", MYSTIC_ASPECT_RATIOS, MysticRequestAspectRatioEnum.Square11),
          GenerationParameterRole.AspectRatio
        ),
        [PARAMETER_KEYS.engine]: createEnumProperty("Engine", `${MAGNIFIC_PROVIDER_NAME} detail engine.`, Object.values(MysticRequestEngineEnum), MysticRequestEngineEnum.Automatic),
        [PARAMETER_KEYS.structureStrength]: createIntegerRangeProperty("Structure strength", "Strength of the optional structure reference.", 0, 100, 50),
        [PARAMETER_KEYS.adherence]: createIntegerRangeProperty("Adherence", "Prompt adherence level.", 0, 100, 50),
        [PARAMETER_KEYS.hdr]: createIntegerRangeProperty("HDR", "Definition and detail level.", 0, 100, 50),
        [PARAMETER_KEYS.creativeDetailing]: createIntegerRangeProperty("Creative detailing", "Level of detail per pixel.", 0, 100, 33),
        [PARAMETER_KEYS.fixedGeneration]: createBooleanProperty("Fixed generation", "Produces consistent outputs for identical parameters.", false),
        [PARAMETER_KEYS.filterNsfw]: createBooleanProperty("Filter NSFW", "Enables NSFW content filtering.", true)
      }),
      resolveRecipeModelTag: request =>
      {
        const preset = readOptionalString(request.parameters ?? {}, PARAMETER_KEYS.model) ?? MysticRequestModelEnum.Realism;
        return createRecipeTag(RECIPE_TAG_PREFIX.magnific, `mystic-${preset}`);
      },
      submit: async context =>
      {
        const structureImage = getOptionalSlotImage(context, GenerationInputSlotRole.Control);
        const styleImage = getOptionalSlotImage(context, GenerationInputSlotRole.Style);
        return await context.client.submitMystic({
          prompt: getRequiredPrompt(context),
          structureReference: structureImage === undefined ? undefined : toBase64(structureImage),
          structureStrength: structureImage === undefined ? undefined : readOptionalNumber(context.parameters, PARAMETER_KEYS.structureStrength),
          styleReference: styleImage === undefined ? undefined : toBase64(styleImage),
          model: readOptionalString<MysticRequestModelEnum>(context.parameters, PARAMETER_KEYS.model),
          resolution: readOptionalString<MysticRequestResolutionEnum>(context.parameters, PARAMETER_KEYS.resolution),
          aspectRatio: readOptionalString<MysticRequestAspectRatioEnum>(context.parameters, PARAMETER_KEYS.aspectRatio),
          engine: readOptionalString<MysticRequestEngineEnum>(context.parameters, PARAMETER_KEYS.engine),
          adherence: readOptionalNumber(context.parameters, PARAMETER_KEYS.adherence),
          hdr: readOptionalNumber(context.parameters, PARAMETER_KEYS.hdr),
          creativeDetailing: readOptionalNumber(context.parameters, PARAMETER_KEYS.creativeDetailing),
          fixedGeneration: readOptionalBoolean(context.parameters, PARAMETER_KEYS.fixedGeneration),
          filterNsfw: readOptionalBoolean(context.parameters, PARAMETER_KEYS.filterNsfw)
        });
      },
      poll: async (client, taskId) => await client.pollMystic(taskId)
    }
  ];

const MODEL_DESCRIPTORS_MAP: ReadonlyMap<string, MagnificModelDescriptor> = new Map(
  [ ...MODEL_DESCRIPTORS_LIST, ...createTextToImageModelDescriptors() ].map(descriptor => [ descriptor.technicalId, descriptor ])
);

export function getMagnificModelDescriptor(modelTechnicalId: string): MagnificModelDescriptor
{
  const descriptor = MODEL_DESCRIPTORS_MAP.get(modelTechnicalId);
  if (descriptor === undefined)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, `Unsupported ${MAGNIFIC_PROVIDER_NAME} AI model '${modelTechnicalId}'.`);
  }
  return descriptor;
}
