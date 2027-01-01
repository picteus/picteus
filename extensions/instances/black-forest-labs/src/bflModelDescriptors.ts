import {
  GenerationError,
  GenerationErrorCode,
  GenerationInputSlotRole,
  GenerationParameterRole
} from "@picteus/extension-sdk";

import { BFL_PROVIDER_NAME, BflModelTechnicalId } from "./bflClient.js";
import {
  assignIndexedInputImages,
  BFL_ALL_OUTPUT_FORMATS,
  BFL_JPEG_PNG_FORMATS,
  BFL_LATEST_VERSION,
  type BflModelDescriptor,
  type BflRecipeUiField,
  type BflSubmitContext,
  buildCommonGenerationFields,
  createAspectRatioProperty,
  createBooleanProperty,
  createCharacterSlot,
  createDimensionProperties,
  createEnumProperty,
  createIntegerProperty,
  createIntegerRangeProperty,
  createMaskSlot,
  createNumberRangeProperty,
  createObjectSchema,
  createPromptUpsamplingProperty,
  createRecipeTag,
  createReferenceSlot,
  createSafetyToleranceProperty,
  createSeedProperty,
  createSourceSlot,
  getOptionalSlotImage,
  getRequiredPrompt,
  getRequiredSlotImage,
  getSlotBase64Images,
  mapOutputFormatToBflFormat,
  mapOutputFormatToJpegPng,
  PARAMETER_KEYS,
  readOptionalBoolean,
  readOptionalNumber,
  readOptionalString,
  SOURCE_IMAGE_REQUIRED_LABEL,
  STANDARD_ASPECT_RATIOS,
  toBase64
} from "./bflDescriptorHelpers.js";
import type { components } from "./generated/bflOpenApi.js";


const FLUX_3_1_ASPECT_RATIOS: readonly string[] = [ ...STANDARD_ASPECT_RATIOS, "match_first_image", "auto" ];
const FLUX_3_ASPECT_RATIOS: readonly string[] = [ ...STANDARD_ASPECT_RATIOS, "auto" ];
const FLUX_3_1_RESOLUTIONS: readonly string[] =
  [ "1MP", "2MP", "4MP", "8MP", "12MP", "16MP", "1k", "2k", "4k", "hd", "fhd", "qhd", "uhd", "match_first_image", "auto" ];
const FLUX_3_RESOLUTIONS: readonly string[] = [ "768sq", "1k", "1.5k", "2k", "4k", "match_input" ];
const FLUX_3_KLEIN_RESOLUTIONS: readonly string[] = [ "768sq", "1k", "1.5k", "2k", "4k" ];
const FLUX_3_1_GROUNDING_MODES: readonly string[] = [ "auto", "force", "off" ];
const FLUX_3_1_QUALITY_MODES: readonly string[] = [ "quality", "fast" ];
const OUTPAINTING_MODES: readonly string[] = [ "high", "fast" ];

const FLUX_2_DIMENSIONS = createDimensionProperties({
  widthDescription: "Output width in pixels (minimum 64).",
  heightDescription: "Output height in pixels (minimum 64).",
  minimum: 64
});

const FLUX_1_DIMENSIONS = createDimensionProperties({
  widthDescription: "Output width in pixels (256 to 1440, multiple of 32).",
  heightDescription: "Output height in pixels (256 to 1440, multiple of 32).",
  minimum: 256,
  maximum: 1440,
  defaultWidth: 1024,
  defaultHeight: 768,
  multipleOf: 32
});

export const RECIPE_UI_FIELDS: readonly BflRecipeUiField[] =
  [
    { key: PARAMETER_KEYS.prompt, label: "Prompt", isMultiline: true, role: GenerationParameterRole.Prompt },
    { key: PARAMETER_KEYS.upsampledPrompt, label: "Upsampled prompt", isMultiline: true },
    { key: PARAMETER_KEYS.mode, label: "Mode", role: GenerationParameterRole.Quality },
    { key: PARAMETER_KEYS.aspectRatio, label: "Aspect ratio", role: GenerationParameterRole.AspectRatio },
    { key: PARAMETER_KEYS.resolution, label: "Resolution", role: GenerationParameterRole.Resolution },
    { key: PARAMETER_KEYS.width, label: "Width", unit: "px", role: GenerationParameterRole.Width },
    { key: PARAMETER_KEYS.height, label: "Height", unit: "px", role: GenerationParameterRole.Height },
    { key: PARAMETER_KEYS.steps, label: "Steps", role: GenerationParameterRole.InferenceSteps },
    { key: PARAMETER_KEYS.guidance, label: "Guidance", role: GenerationParameterRole.GuidanceScale },
    { key: PARAMETER_KEYS.safetyTolerance, label: "Safety tolerance", role: GenerationParameterRole.SafetyTolerance },
    { key: PARAMETER_KEYS.grounding, label: "Web grounding" },
    { key: PARAMETER_KEYS.promptUpsampling, label: "Prompt upsampling", role: GenerationParameterRole.PromptEnhancement },
    { key: PARAMETER_KEYS.disablePup, label: "Disable prompt upsampling" },
    { key: PARAMETER_KEYS.raw, label: "Raw mode" },
    { key: PARAMETER_KEYS.imagePromptStrength, label: "Image prompt strength" },
    { key: PARAMETER_KEYS.top, label: "Expand top", unit: "px" },
    { key: PARAMETER_KEYS.bottom, label: "Expand bottom", unit: "px" },
    { key: PARAMETER_KEYS.left, label: "Expand left", unit: "px" },
    { key: PARAMETER_KEYS.right, label: "Expand right", unit: "px" },
    { key: PARAMETER_KEYS.referenceOffsetX, label: "Reference offset X", unit: "px" },
    { key: PARAMETER_KEYS.referenceOffsetY, label: "Reference offset Y", unit: "px" },
    { key: PARAMETER_KEYS.autoCrop, label: "Auto crop" },
    { key: PARAMETER_KEYS.dilatePixels, label: "Mask dilation", unit: "px" },
    { key: PARAMETER_KEYS.seed, label: "Seed", role: GenerationParameterRole.Seed }
  ];

function buildFlux3BasePayload(context: BflSubmitContext): {
  readonly prompt: string;
  readonly images: string[] | undefined;
  readonly aspect_ratio: string | undefined;
  readonly resolution: string | undefined;
  readonly width: number | undefined;
  readonly height: number | undefined;
  readonly safety_tolerance: number | undefined;
}
{
  const images = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
  return {
    prompt: getRequiredPrompt(context),
    images: images.length > 0 ? images : undefined,
    aspect_ratio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
    resolution: readOptionalString(context.parameters, PARAMETER_KEYS.resolution),
    width: readOptionalNumber(context.parameters, PARAMETER_KEYS.width),
    height: readOptionalNumber(context.parameters, PARAMETER_KEYS.height),
    safety_tolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance)
  };
}

function buildFlux2CommonPayload(
  context: BflSubmitContext,
  maximumReferenceImages: number
): Record<string, unknown>
{
  const payload: Record<string, unknown> =
    {
      prompt: getRequiredPrompt(context)
    };
  const referenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
  assignIndexedInputImages(payload, referenceImages, maximumReferenceImages);

  const width = readOptionalNumber(context.parameters, PARAMETER_KEYS.width);
  const height = readOptionalNumber(context.parameters, PARAMETER_KEYS.height);
  if (width !== undefined)
  {
    payload["width"] = width;
  }
  if (height !== undefined)
  {
    payload["height"] = height;
  }

  const commonFields = buildCommonGenerationFields(context);
  if (commonFields.seed !== undefined)
  {
    payload["seed"] = commonFields.seed;
  }
  if (commonFields.safety_tolerance !== undefined)
  {
    payload["safety_tolerance"] = commonFields.safety_tolerance;
  }
  if (commonFields.output_format !== undefined)
  {
    payload["output_format"] = commonFields.output_format;
  }
  return payload;
}

function createFlux2Descriptor(
  technicalId: BflModelTechnicalId.FLUX_2_MAX | BflModelTechnicalId.FLUX_2_PRO,
  endpointPath: "/v1/flux-2-max" | "/v1/flux-2-pro"
): BflModelDescriptor
{
  return {
    technicalId,
    prompt: { required: true },
    inputSlots:
      [
        createReferenceSlot(0, 8, "Optional reference images (up to 8) for image editing or multi-reference composition.")
      ],
    outputFormats: BFL_ALL_OUTPUT_FORMATS,
    parameters: createObjectSchema({
      ...FLUX_2_DIMENSIONS,
      [PARAMETER_KEYS.disablePup]: createBooleanProperty("Disable prompt upsampling", "Generate from the prompt verbatim without automatic upsampling.", false),
      [PARAMETER_KEYS.seed]: createSeedProperty(),
      [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
    }),
    recipeModelTag: createRecipeTag(technicalId),
    submit: async context =>
    {
      const payload = buildFlux2CommonPayload(context, 8) as components["schemas"]["Flux2Inputs"];
      const disablePup = readOptionalBoolean(context.parameters, PARAMETER_KEYS.disablePup);
      if (disablePup !== undefined)
      {
        payload.disable_pup = disablePup;
      }
      return await context.client.submit(endpointPath, payload);
    }
  };
}

function createFlux2KleinDescriptor(
  technicalId: BflModelTechnicalId.FLUX_2_KLEIN_9B | BflModelTechnicalId.FLUX_2_KLEIN_4B,
  endpointPath: "/v1/flux-2-klein-9b" | "/v1/flux-2-klein-4b"
): BflModelDescriptor
{
  return {
    technicalId,
    prompt: { required: true },
    inputSlots:
      [
        createReferenceSlot(0, 4, "Optional reference images (up to 4) for image editing or composition.")
      ],
    outputFormats: BFL_ALL_OUTPUT_FORMATS,
    parameters: createObjectSchema({
      ...FLUX_2_DIMENSIONS,
      [PARAMETER_KEYS.seed]: createSeedProperty(),
      [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
    }),
    recipeModelTag: createRecipeTag(technicalId),
    submit: async context =>
    {
      const payload = buildFlux2CommonPayload(context, 4) as components["schemas"]["Flux2KleinInputs"];
      return await context.client.submit(endpointPath, payload);
    }
  };
}

function createFluxKontextDescriptor(
  technicalId: BflModelTechnicalId.FLUX_KONTEXT_MAX | BflModelTechnicalId.FLUX_KONTEXT_PRO,
  endpointPath: "/v1/flux-kontext-max" | "/v1/flux-kontext-pro"
): BflModelDescriptor
{
  return {
    technicalId,
    prompt: { required: true },
    inputSlots:
      [
        createReferenceSlot(0, 4, "Optional source or reference images (up to 4) for Kontext editing.")
      ],
    outputFormats: BFL_ALL_OUTPUT_FORMATS,
    parameters: createObjectSchema({
      [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(STANDARD_ASPECT_RATIOS, undefined, "Target aspect ratio between 21:9 and 9:21."),
      [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
      [PARAMETER_KEYS.seed]: createSeedProperty(),
      [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
    }),
    recipeModelTag: createRecipeTag(technicalId),
    submit: async context =>
    {
      const payload: components["schemas"]["FluxKontextProInputs"] =
        {
          prompt: getRequiredPrompt(context),
          aspect_ratio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
          prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
          ...buildCommonGenerationFields(context)
        };
      const referenceImages = getSlotBase64Images(context, GenerationInputSlotRole.Reference);
      assignIndexedInputImages(payload as Record<string, unknown>, referenceImages, 4);
      return await context.client.submit(endpointPath, payload);
    }
  };
}

const MODEL_DESCRIPTORS: readonly BflModelDescriptor[] =
  [
    {
      technicalId: BflModelTechnicalId.FLUX_3_1_IMAGE,
      prompt: { required: true },
      inputSlots:
        [
          createReferenceSlot(0, 10, "Optional reference or target images (up to 10; up to 9 when a mask is supplied)."),
          createMaskSlot(0, "Optional local edit mask aligned with the first input image (white changes, black is preserved).")
        ],
      outputFormats: BFL_JPEG_PNG_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.mode]: createEnumProperty("Mode", "Trade-off between generation speed and fidelity.", FLUX_3_1_QUALITY_MODES, "quality", { isInlineRadio: true, role: GenerationParameterRole.Quality }),
        [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(FLUX_3_1_ASPECT_RATIOS, "auto"),
        [PARAMETER_KEYS.resolution]: createEnumProperty("Resolution", "Output size tier or megapixel target.", FLUX_3_1_RESOLUTIONS, "auto", { role: GenerationParameterRole.Resolution }),
        ...createDimensionProperties({
          widthDescription: "Exact output width in pixels (set together with height).",
          heightDescription: "Exact output height in pixels (set together with width).",
          minimum: 64,
          maximum: 6256
        }),
        [PARAMETER_KEYS.grounding]: createEnumProperty("Web grounding", "Controls web lookups for reference facts and images.", FLUX_3_1_GROUNDING_MODES, "auto", { isInlineRadio: true }),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_3_1_IMAGE),
      submit: async context =>
      {
        const basePayload = buildFlux3BasePayload(context);
        const maskImage = getOptionalSlotImage(context, GenerationInputSlotRole.Mask);
        const payload: components["schemas"]["Flux31ImageInputs"] =
          {
            ...basePayload,
            aspect_ratio: basePayload.aspect_ratio as components["schemas"]["Flux31ImageInputs"]["aspect_ratio"],
            resolution: basePayload.resolution as components["schemas"]["Flux31ImageInputs"]["resolution"],
            mask: maskImage === undefined ? undefined : toBase64(maskImage),
            mode: readOptionalString(context.parameters, PARAMETER_KEYS.mode) as components["schemas"]["Flux31ImageInputs"]["mode"],
            grounding: readOptionalString(context.parameters, PARAMETER_KEYS.grounding) as components["schemas"]["Flux31ImageInputs"]["grounding"],
            output_format: mapOutputFormatToJpegPng(context.request.outputFormat),
            version: BFL_LATEST_VERSION
          };
        return await context.client.submit("/v1/flux-3.1-image", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_3_IMAGE,
      prompt: { required: true },
      inputSlots:
        [
          createReferenceSlot(0, 10, "Optional reference images (up to 10) to edit or draw from.")
        ],
      parameters: createObjectSchema({
        [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(FLUX_3_ASPECT_RATIOS, "auto"),
        [PARAMETER_KEYS.resolution]: createEnumProperty("Resolution", "Equal-pixel-area resolution tier.", FLUX_3_RESOLUTIONS, "1k", { role: GenerationParameterRole.Resolution }),
        ...createDimensionProperties({
          widthDescription: "Exact output width in pixels (256 to 6256; overrides resolution and aspect ratio).",
          heightDescription: "Exact output height in pixels (256 to 6256; set together with width).",
          minimum: 256,
          maximum: 6256
        }),
        [PARAMETER_KEYS.grounding]: createBooleanProperty("Web grounding", "Allow external web and image search grounding for the prompt.", true),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_3_IMAGE),
      submit: async context =>
      {
        const basePayload = buildFlux3BasePayload(context);
        const payload: components["schemas"]["Flux3ImageInputs"] =
          {
            ...basePayload,
            aspect_ratio: basePayload.aspect_ratio as components["schemas"]["Flux3ImageInputs"]["aspect_ratio"],
            resolution: basePayload.resolution as components["schemas"]["Flux3ImageInputs"]["resolution"],
            grounding: readOptionalBoolean(context.parameters, PARAMETER_KEYS.grounding),
            version: BFL_LATEST_VERSION
          };
        return await context.client.submit("/v1/flux-3-image", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_3_IMAGE_KLEIN,
      prompt: { required: true },
      inputSlots:
        [
          createReferenceSlot(0, 10, "Optional reference images (up to 10; the first image is treated as the primary edit target).")
        ],
      outputFormats: BFL_JPEG_PNG_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(FLUX_3_ASPECT_RATIOS, "auto"),
        [PARAMETER_KEYS.resolution]: createEnumProperty("Resolution", "Equal-area size tier.", FLUX_3_KLEIN_RESOLUTIONS, undefined, { role: GenerationParameterRole.Resolution }),
        ...createDimensionProperties({
          widthDescription: "Exact output width in pixels (64 to 6256; set together with height).",
          heightDescription: "Exact output height in pixels (64 to 6256; set together with width).",
          minimum: 64,
          maximum: 6256
        }),
        [PARAMETER_KEYS.steps]: createIntegerRangeProperty("Steps", "Number of denoising steps.", 1, 16, 16, GenerationParameterRole.InferenceSteps),
        [PARAMETER_KEYS.seed]: createSeedProperty(4_294_967_295),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_3_IMAGE_KLEIN),
      submit: async context =>
      {
        const basePayload = buildFlux3BasePayload(context);
        const payload: components["schemas"]["Flux3ImageKleinInputs"] =
          {
            ...basePayload,
            aspect_ratio: basePayload.aspect_ratio as components["schemas"]["Flux3ImageKleinInputs"]["aspect_ratio"],
            resolution: basePayload.resolution as components["schemas"]["Flux3ImageKleinInputs"]["resolution"],
            steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
            seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
            output_format: mapOutputFormatToJpegPng(context.request.outputFormat)
          };
        return await context.client.submit("/v1/flux-3-image-klein", payload);
      }
    },
    createFlux2Descriptor(BflModelTechnicalId.FLUX_2_MAX, "/v1/flux-2-max"),
    createFlux2Descriptor(BflModelTechnicalId.FLUX_2_PRO, "/v1/flux-2-pro"),
    {
      technicalId: BflModelTechnicalId.FLUX_2_FLEX,
      prompt: { required: true },
      inputSlots:
        [
          createReferenceSlot(0, 8, "Optional reference images (up to 8) for image editing or multi-reference composition.")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        ...FLUX_2_DIMENSIONS,
        [PARAMETER_KEYS.steps]: createIntegerRangeProperty("Steps", "Number of inference steps.", 1, 50, 50, GenerationParameterRole.InferenceSteps),
        [PARAMETER_KEYS.guidance]: createNumberRangeProperty("Guidance", "Guidance scale (higher values follow the prompt more strictly).", 1.5, 10, 4.5, GenerationParameterRole.GuidanceScale),
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(true, "Automatically enrich the prompt before generation."),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_2_FLEX),
      submit: async context =>
      {
        const payload = buildFlux2CommonPayload(context, 8) as components["schemas"]["Flux2FlexInputs"];
        payload.steps = readOptionalNumber(context.parameters, PARAMETER_KEYS.steps);
        payload.guidance = readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance);
        payload.prompt_upsampling = readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling);
        return await context.client.submit("/v1/flux-2-flex", payload);
      }
    },
    createFlux2KleinDescriptor(BflModelTechnicalId.FLUX_2_KLEIN_9B, "/v1/flux-2-klein-9b"),
    createFlux2KleinDescriptor(BflModelTechnicalId.FLUX_2_KLEIN_4B, "/v1/flux-2-klein-4b"),
    createFluxKontextDescriptor(BflModelTechnicalId.FLUX_KONTEXT_MAX, "/v1/flux-kontext-max"),
    createFluxKontextDescriptor(BflModelTechnicalId.FLUX_KONTEXT_PRO, "/v1/flux-kontext-pro"),
    {
      technicalId: BflModelTechnicalId.FLUX_PRO_1_1_ULTRA,
      prompt: { required: false },
      inputSlots:
        [
          createReferenceSlot(0, 1, "Optional image prompt to remix with FLUX 1.1 Pro Ultra.", "Image prompt")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.aspectRatio]: createAspectRatioProperty(STANDARD_ASPECT_RATIOS, "16:9", "Aspect ratio between 21:9 and 9:21."),
        [PARAMETER_KEYS.raw]: createBooleanProperty("Raw mode", "Generate less processed, more natural-looking photographs.", false),
        [PARAMETER_KEYS.imagePromptStrength]: createNumberRangeProperty("Image prompt strength", "Blend weight between text prompt and optional image prompt.", 0, 1, 0.1),
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_PRO_1_1_ULTRA),
      submit: async context =>
      {
        const imagePrompt = getOptionalSlotImage(context, GenerationInputSlotRole.Reference);
        const payload: components["schemas"]["FluxUltraInput"] =
          {
            prompt: context.prompt?.trim() ?? "",
            aspect_ratio: readOptionalString(context.parameters, PARAMETER_KEYS.aspectRatio),
            raw: readOptionalBoolean(context.parameters, PARAMETER_KEYS.raw),
            image_prompt: imagePrompt === undefined ? undefined : toBase64(imagePrompt),
            image_prompt_strength: imagePrompt === undefined ? undefined : readOptionalNumber(context.parameters, PARAMETER_KEYS.imagePromptStrength),
            prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-pro-1.1-ultra", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_PRO_1_1,
      prompt: { required: false },
      inputSlots:
        [
          createReferenceSlot(0, 1, "Optional Redux image prompt.", "Image prompt")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        ...FLUX_1_DIMENSIONS,
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_PRO_1_1),
      submit: async context =>
      {
        const imagePrompt = getOptionalSlotImage(context, GenerationInputSlotRole.Reference);
        const payload: components["schemas"]["FluxPro11Inputs"] =
          {
            prompt: context.prompt?.trim() ?? "",
            image_prompt: imagePrompt === undefined ? undefined : toBase64(imagePrompt),
            width: readOptionalNumber(context.parameters, PARAMETER_KEYS.width),
            height: readOptionalNumber(context.parameters, PARAMETER_KEYS.height),
            prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-pro-1.1", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_DEV,
      prompt: { required: true },
      inputSlots:
        [
          createReferenceSlot(0, 1, "Optional image prompt.", "Image prompt")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        ...FLUX_1_DIMENSIONS,
        [PARAMETER_KEYS.steps]: createIntegerRangeProperty("Steps", "Number of inference steps.", 1, 50, 28, GenerationParameterRole.InferenceSteps),
        [PARAMETER_KEYS.guidance]: createNumberRangeProperty("Guidance", "Guidance scale for prompt adherence.", 1.5, 5, 3, GenerationParameterRole.GuidanceScale),
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(false, "Automatically enrich the prompt before generation."),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_DEV),
      submit: async context =>
      {
        const imagePrompt = getOptionalSlotImage(context, GenerationInputSlotRole.Reference);
        const payload: components["schemas"]["FluxDevInputs"] =
          {
            prompt: getRequiredPrompt(context),
            image_prompt: imagePrompt === undefined ? undefined : toBase64(imagePrompt),
            width: readOptionalNumber(context.parameters, PARAMETER_KEYS.width),
            height: readOptionalNumber(context.parameters, PARAMETER_KEYS.height),
            steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
            guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
            prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-dev", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_PRO_1_0_FILL,
      prompt: { required: false },
      inputSlots:
        [
          createSourceSlot("Source image to inpaint (may include an alpha channel mask if no separate mask is supplied)."),
          createMaskSlot(0, "Optional black-and-white mask matching the source image dimensions (white areas are regenerated).")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.steps]: createIntegerRangeProperty("Steps", "Number of inference steps.", 15, 50, 50, GenerationParameterRole.InferenceSteps),
        [PARAMETER_KEYS.guidance]: createNumberRangeProperty("Guidance", "Guidance strength for the inpainting process.", 1.5, 100, 60, GenerationParameterRole.GuidanceScale),
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(false, "Automatically enrich the prompt before inpainting."),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_PRO_1_0_FILL),
      submit: async context =>
      {
        const sourceImage = getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
        const maskImage = getOptionalSlotImage(context, GenerationInputSlotRole.Mask);
        const payload: components["schemas"]["FluxProFillInputs"] =
          {
            image: toBase64(sourceImage),
            mask: maskImage === undefined ? undefined : toBase64(maskImage),
            prompt: context.prompt?.trim(),
            steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
            guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
            prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-pro-1.0-fill", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_PRO_1_0_EXPAND,
      prompt: { required: false },
      inputSlots:
        [
          createSourceSlot("Source image to expand along one or more borders.")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.top]: createIntegerRangeProperty("Expand top", "Pixels to add at the top border.", 0, 2048, 0),
        [PARAMETER_KEYS.bottom]: createIntegerRangeProperty("Expand bottom", "Pixels to add at the bottom border.", 0, 2048, 0),
        [PARAMETER_KEYS.left]: createIntegerRangeProperty("Expand left", "Pixels to add at the left border.", 0, 2048, 0),
        [PARAMETER_KEYS.right]: createIntegerRangeProperty("Expand right", "Pixels to add at the right border.", 0, 2048, 0),
        [PARAMETER_KEYS.steps]: createIntegerRangeProperty("Steps", "Number of inference steps.", 15, 50, 50, GenerationParameterRole.InferenceSteps),
        [PARAMETER_KEYS.guidance]: createNumberRangeProperty("Guidance", "Guidance strength for the expansion process.", 1.5, 100, 60, GenerationParameterRole.GuidanceScale),
        [PARAMETER_KEYS.promptUpsampling]: createPromptUpsamplingProperty(false, "Automatically enrich the prompt before outpainting."),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_PRO_1_0_EXPAND),
      submit: async context =>
      {
        const sourceImage = getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
        const payload: components["schemas"]["FluxProExpandInputs"] =
          {
            image: toBase64(sourceImage),
            top: readOptionalNumber(context.parameters, PARAMETER_KEYS.top),
            bottom: readOptionalNumber(context.parameters, PARAMETER_KEYS.bottom),
            left: readOptionalNumber(context.parameters, PARAMETER_KEYS.left),
            right: readOptionalNumber(context.parameters, PARAMETER_KEYS.right),
            prompt: context.prompt?.trim(),
            steps: readOptionalNumber(context.parameters, PARAMETER_KEYS.steps),
            guidance: readOptionalNumber(context.parameters, PARAMETER_KEYS.guidance),
            prompt_upsampling: readOptionalBoolean(context.parameters, PARAMETER_KEYS.promptUpsampling),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-pro-1.0-expand", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_TOOLS_OUTPAINTING_V1,
      prompt: { required: false },
      inputSlots:
        [
          createSourceSlot("Source image to extend onto the target output canvas.")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema(
        {
          ...createDimensionProperties({
            widthDescription: "Target output canvas width in pixels (minimum 64).",
            heightDescription: "Target output canvas height in pixels (minimum 64).",
            minimum: 64,
            defaultWidth: 1024,
            defaultHeight: 1024
          }),
          [PARAMETER_KEYS.mode]: createEnumProperty("Mode", "Quality and speed trade-off.", OUTPAINTING_MODES, "high", { isInlineRadio: true, role: GenerationParameterRole.Quality }),
          [PARAMETER_KEYS.referenceOffsetX]: createIntegerProperty("Reference offset X", "Optional horizontal offset in pixels for placing the source image (omit to center)."),
          [PARAMETER_KEYS.referenceOffsetY]: createIntegerProperty("Reference offset Y", "Optional vertical offset in pixels for placing the source image (omit to center)."),
          [PARAMETER_KEYS.autoCrop]: createBooleanProperty("Auto crop", "Crop the source image to canvas bounds when it extends past the edges.", false),
          [PARAMETER_KEYS.disablePup]: createBooleanProperty("Disable prompt upsampling", "Skip the image-aware prompt upsampler for lower latency.", false),
          [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
        },
        [ PARAMETER_KEYS.width, PARAMETER_KEYS.height ]
      ),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_TOOLS_OUTPAINTING_V1),
      submit: async context =>
      {
        const sourceImage = getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
        const width = readOptionalNumber(context.parameters, PARAMETER_KEYS.width);
        const height = readOptionalNumber(context.parameters, PARAMETER_KEYS.height);
        if (width === undefined || height === undefined)
        {
          throw new GenerationError(GenerationErrorCode.InvalidParameters, "Both width and height are required for FLUX Tools Outpainting.");
        }
        const payload: components["schemas"]["FluxOutpaintingInputs"] =
          {
            input_image: toBase64(sourceImage),
            width,
            height,
            prompt: context.prompt?.trim(),
            mode: readOptionalString(context.parameters, PARAMETER_KEYS.mode) as components["schemas"]["FluxOutpaintingInputs"]["mode"],
            reference_offset_x: readOptionalNumber(context.parameters, PARAMETER_KEYS.referenceOffsetX),
            reference_offset_y: readOptionalNumber(context.parameters, PARAMETER_KEYS.referenceOffsetY),
            auto_crop: readOptionalBoolean(context.parameters, PARAMETER_KEYS.autoCrop),
            disable_pup: readOptionalBoolean(context.parameters, PARAMETER_KEYS.disablePup),
            safety_tolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
            output_format: mapOutputFormatToBflFormat(context.request.outputFormat)
          };
        return await context.client.submit("/v1/flux-tools/outpainting-v1", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_TOOLS_ERASE_V1,
      inputSlots:
        [
          createSourceSlot("Source image containing the object to remove."),
          createMaskSlot(1, "Black-and-white mask matching source dimensions (white marks the object to erase).")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.dilatePixels]: createIntegerRangeProperty("Mask dilation", "Pixels to dilate the mask before object removal.", 0, 25, 10),
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_TOOLS_ERASE_V1),
      submit: async context =>
      {
        const sourceImage = getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
        const maskImage = getRequiredSlotImage(context, GenerationInputSlotRole.Mask, "A mask image");
        const payload: components["schemas"]["Flux2EraseInputs"] =
          {
            image: toBase64(sourceImage),
            mask: toBase64(maskImage),
            dilate_pixels: readOptionalNumber(context.parameters, PARAMETER_KEYS.dilatePixels),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-tools/erase-v1", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_TOOLS_DEBLUR_V1,
      inputSlots:
        [
          createSourceSlot("Blurry source image to restore.")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_TOOLS_DEBLUR_V1),
      submit: async context =>
      {
        const sourceImage = getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
        const payload: components["schemas"]["Flux2DeblurInputs"] =
          {
            image: toBase64(sourceImage),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-tools/deblur-v1", payload);
      }
    },
    {
      technicalId: BflModelTechnicalId.FLUX_TOOLS_VTO_V2,
      prompt: { required: true },
      inputSlots:
        [
          createCharacterSlot("Image of the person wearing the target garment."),
          createReferenceSlot(1, 1, "Image of the garment to try on.", "Garment image")
        ],
      outputFormats: BFL_ALL_OUTPUT_FORMATS,
      parameters: createObjectSchema({
        [PARAMETER_KEYS.seed]: createSeedProperty(),
        [PARAMETER_KEYS.safetyTolerance]: createSafetyToleranceProperty()
      }),
      recipeModelTag: createRecipeTag(BflModelTechnicalId.FLUX_TOOLS_VTO_V2),
      submit: async context =>
      {
        const personImage = getRequiredSlotImage(context, GenerationInputSlotRole.Character, "A person image");
        const garmentImage = getRequiredSlotImage(context, GenerationInputSlotRole.Reference, "A garment image");
        const payload: components["schemas"]["Flux2KleinTryonInputs"] =
          {
            prompt: getRequiredPrompt(context),
            person: toBase64(personImage),
            garment: toBase64(garmentImage),
            ...buildCommonGenerationFields(context)
          };
        return await context.client.submit("/v1/flux-tools/vto-v2", payload);
      }
    }
  ];

const MODEL_DESCRIPTORS_BY_ID: ReadonlyMap<string, BflModelDescriptor> = new Map(
  MODEL_DESCRIPTORS.map(descriptor => [ descriptor.technicalId, descriptor ])
);

export function getBflModelDescriptor(modelTechnicalId: string): BflModelDescriptor
{
  const descriptor = MODEL_DESCRIPTORS_BY_ID.get(modelTechnicalId);
  if (descriptor === undefined)
  {
    throw new GenerationError(
      GenerationErrorCode.InvalidParameters,
      `Unsupported ${BFL_PROVIDER_NAME} model '${modelTechnicalId}'.`
    );
  }
  return descriptor;
}
