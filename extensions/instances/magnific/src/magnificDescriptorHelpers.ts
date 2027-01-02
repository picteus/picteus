import { Buffer } from "node:buffer";

import {
  type AiModelGenerationInputSlot,
  AssetKind,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  type GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  ImageFormat,
  type ImageGenerationRequest
} from "@picteus/extension-sdk";

import { type MagnificClient, type MagnificModelTechnicalId, type MagnificTaskStatus } from "./magnificClient.js";


export interface MagnificDownloadedImage
{

  readonly imageId: string;

  readonly bytes: Buffer;

}

export interface MagnificSubmitContext
{

  readonly client: MagnificClient;

  readonly request: ImageGenerationRequest;

  readonly parameters: Record<string, unknown>;

  readonly prompt?: string;

  readonly slotsByRole: ReadonlyMap<GenerationInputSlotRole, readonly MagnificDownloadedImage[]>;

}

export interface MagnificRecipeUiField
{

  readonly key: string;

  readonly label: string;

  readonly isMultiline?: boolean;

  readonly unit?: string;

  readonly role?: GenerationParameterRole;

}

export interface MagnificOutputSpecification
{

  readonly formats?: readonly ImageFormat[];

  readonly maximumCount?: number;

}

export interface MagnificModelDescriptor
{

  readonly technicalId: MagnificModelTechnicalId;

  readonly executionMode: GenerationExecutionMode;

  readonly prompt?: { readonly required: boolean; readonly maximumLength?: number };

  readonly inputSlots: readonly AiModelGenerationInputSlot[];

  readonly output?: MagnificOutputSpecification;

  readonly parameters?: Record<string, unknown>;

  readonly resolveRecipeModelTag: (request: ImageGenerationRequest) => string;

  readonly submit: (context: MagnificSubmitContext) => Promise<MagnificTaskStatus>;

  readonly poll?: (client: MagnificClient, taskId: string) => Promise<MagnificTaskStatus>;

}

export const MAGNIFIC_JPEG_PNG_FORMATS: readonly ImageFormat[] = [ ImageFormat.Png, ImageFormat.Jpeg ];
export const MAGNIFIC_ALL_OUTPUT_FORMATS: readonly ImageFormat[] = [ ImageFormat.Png, ImageFormat.Jpeg, ImageFormat.Webp ];

export function mapOutputFormatToMagnificFormat<FormatType extends string = string>(
  outputFormat: ImageFormat | undefined
): FormatType | undefined
{
  switch (outputFormat)
  {
    case ImageFormat.Png:
      return "png" as FormatType;
    case ImageFormat.Jpeg:
      return "jpeg" as FormatType;
    case ImageFormat.Webp:
      return "webp" as FormatType;
    default:
      return undefined;
  }
}

export const SOURCE_SLOT_ID = "source";
export const MASK_SLOT_ID = "mask";
export const STYLE_SLOT_ID = "style";
export const CHARACTER_SLOT_ID = "character";
export const LIGHTING_SLOT_ID = "lighting";
export const CONTROL_SLOT_ID = "control";
export const REFERENCE_SLOT_ID = "reference";

export const SOURCE_IMAGE_REQUIRED_LABEL = "A source image";
export const REFERENCE_IMAGE_REQUIRED_LABEL = "At least one reference image";

export const RECIPE_TAG_PREFIX =
  {
    blackForestLabs: "black-forest-labs",
    google: "google",
    ideogram: "ideogram",
    magnific: "magnific",
    magnifik: "magnifik",
    openai: "openai",
    qwen: "qwen",
    recraft: "recraft",
    runway: "runway",
    seedream: "seedream"
  } as const;

export const PARAMETER_KEYS =
  {
    adherence: "adherence",
    aspectRatio: "aspectRatio",
    background: "background",
    bottom: "bottom",
    changeBackground: "changeBackground",
    creativeDetailing: "creativeDetailing",
    creativity: "creativity",
    enableSafetyChecker: "enableSafetyChecker",
    engine: "engine",
    enhancePrompt: "enhancePrompt",
    filterNsfw: "filterNsfw",
    fixedGeneration: "fixedGeneration",
    flavor: "flavor",
    fractality: "fractality",
    guidance: "guidance",
    guidanceScale: "guidanceScale",
    hdr: "hdr",
    height: "height",
    horizontalAngle: "horizontalAngle",
    imageSize: "imageSize",
    imagination: "imagination",
    interpolateFromOriginal: "interpolateFromOriginal",
    isPortrait: "isPortrait",
    left: "left",
    lightTransferStrength: "lightTransferStrength",
    magicPrompt: "magicPrompt",
    mode: "mode",
    model: "model",
    moderation: "moderation",
    negativePrompt: "negativePrompt",
    numImages: "numImages",
    numInferenceSteps: "numInferenceSteps",
    optimizedFor: "optimizedFor",
    outputCompression: "outputCompression",
    outputFormat: "outputFormat",
    portraitBeautifier: "portraitBeautifier",
    portraitStyle: "portraitStyle",
    preserveDetails: "preserveDetails",
    prompt: "prompt",
    promptUpsampling: "promptUpsampling",
    quality: "quality",
    ratio: "ratio",
    renderingSpeed: "renderingSpeed",
    resemblance: "resemblance",
    resolution: "resolution",
    right: "right",
    safetyTolerance: "safetyTolerance",
    scaleFactor: "scaleFactor",
    seed: "seed",
    sharpen: "sharpen",
    skinDetail: "skinDetail",
    smartGrain: "smartGrain",
    steps: "steps",
    structureStrength: "structureStrength",
    style: "style",
    styleStrength: "styleStrength",
    styleType: "styleType",
    thinkingLevel: "thinkingLevel",
    tier: "tier",
    tiles: "tiles",
    top: "top",
    ultraDetail: "ultraDetail",
    useGoogleSearchTool: "useGoogleSearchTool",
    variant: "variant",
    verticalAngle: "verticalAngle",
    width: "width",
    zoom: "zoom"
  } as const;

export function createRecipeTag(prefix: string, modelSlug: string): string
{
  return `${prefix}/${modelSlug}`;
}

export function createObjectSchema(
  properties: Record<string, unknown>,
  required: readonly string[] = []
): Record<string, unknown>
{
  return GenerationApiHelper.createParametersSchema(properties, required);
}

// We decode YAML 1.1 sexagesimal integers (e.g. "61" -> "1:1", "969" -> "16:9") back into ratio strings.
export function decodeAspectRatioValues(values: readonly string[]): string[]
{
  return values.map(value =>
  {
    if (/^\d+$/.test(value) === true)
    {
      const numericValue = Number(value);
      return `${Math.floor(numericValue / 60)}:${numericValue % 60}`;
    }
    return value;
  });
}

export function createSlot(
  id: string,
  label: string,
  role: GenerationInputSlotRole,
  minimumCount: number,
  maximumCount: number,
  description: string
): AiModelGenerationInputSlot
{
  return {
    id,
    label,
    role,
    minimumCount,
    maximumCount,
    acceptedAssets: [ { kind: AssetKind.Image } ],
    description
  };
}

export function createSourceSlot(description: string): AiModelGenerationInputSlot
{
  return createSlot(SOURCE_SLOT_ID, "Source image", GenerationInputSlotRole.Source, 1, 1, description);
}

const MAGNIFIC_ENUM_LABELS: Readonly<Record<string, string>> =
  {
    "3d_cartoon": "3D cartoon",
    "3d_renders": "3D renders",
    art_n_illustration: "Art & illustration",
    auto: "Auto",
    contrasted_n_hdr: "Contrasted & HDR",
    donotstyle: "Do not style",
    donotstyle_sharp: "Do not style (sharp)",
    films_n_photography: "Films & photography",
    gen_z: "Gen Z",
    magnific_illusio: "Illusio",
    magnific_sharpy: "Sharpy",
    magnific_sparkle: "Sparkle",
    nature_n_landscapes: "Nature & landscapes",
    no_make_up: "No make-up",
    original: "Original",
    photo_denoiser: "Photo denoiser",
    science_fiction_n_horror: "Sci-fi & horror",
    square: "Square",
    square_hd: "Square HD",
    videogame_assets: "Video game assets",
    xhigh: "Extra high"
  };

function formatMagnificEnumLabel(value: string | number, labelSuffix?: string): string
{
  if (typeof value === "number")
  {
    return labelSuffix !== undefined ? `${value}${labelSuffix}` : String(value);
  }
  const normalizedKey = value.toLowerCase();
  const explicitLabel = MAGNIFIC_ENUM_LABELS[normalizedKey];
  if (explicitLabel !== undefined)
  {
    return explicitLabel;
  }
  const ratioSuffixMatch = /^.+_(\d+)_(\d+)$/.exec(value);
  if (ratioSuffixMatch !== null)
  {
    return `${ratioSuffixMatch[1]}:${ratioSuffixMatch[2]}`;
  }
  const kiloMatch = /^(\d+(?:\.\d+)?)k$/i.exec(value);
  if (kiloMatch !== null)
  {
    return `${kiloMatch[1]}K`;
  }
  if (/^\d+:\d+$/.test(value) === true)
  {
    return value;
  }
  const words = normalizedKey.replaceAll("_", " ");
  return words.length > 0 ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : value;
}

const MAXIMUM_SEGMENTED_OPTIONS = 3;

export function resolveCompactEnumWidget(values: readonly (string | number)[]): "radio" | "segmented"
{
  return values.length <= MAXIMUM_SEGMENTED_OPTIONS ? "segmented" : "radio";
}

export interface MagnificEnumPropertyOptions
{

  readonly widget?: "radio" | "segmented";

  readonly role?: GenerationParameterRole;

  readonly labelSuffix?: string;

}

export function createIntegerRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue: number,
  role?: GenerationParameterRole
): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: "integer",
      title,
      description,
      minimum,
      maximum,
      default: defaultValue,
      ui: { widget: "range" }
    };
  return withSemanticRole(schema, role);
}

export function createNumberRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue: number,
  role?: GenerationParameterRole,
  multipleOf?: number
): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: "number",
      title,
      description,
      minimum,
      maximum,
      default: defaultValue,
      ...(multipleOf === undefined ? {} : { multipleOf })
    };
  return withSemanticRole(schema, role);
}

export function createEnumProperty(
  title: string,
  description: string,
  values: readonly (string | number)[],
  defaultValue?: string | number,
  options: MagnificEnumPropertyOptions = {}
): Record<string, unknown>
{
  const labeledOptions = values.map(value => ({
    const: value,
    title: formatMagnificEnumLabel(value, options.labelSuffix)
  }));
  const constraint = labeledOptions.every(option => option.title === String(option.const)) === true
    ? { enum: [ ...values ] }
    : { oneOf: labeledOptions };

  const schema: Record<string, unknown> =
    {
      type: typeof values[0] === "number" ? "integer" : "string",
      title,
      description,
      ...constraint
    };
  if (defaultValue !== undefined)
  {
    schema["default"] = defaultValue;
  }
  if (options.widget === "radio")
  {
    schema["ui"] = { widget: "radio", inline: true };
  }
  else if (options.widget === "segmented")
  {
    schema["ui"] = { widget: "segmented" };
  }
  return withSemanticRole(schema, options.role);
}

export function createAspectRatioProperty(
  values: readonly string[],
  defaultValue = values[0],
  description = "Output image aspect ratio."
): Record<string, unknown>
{
  return createEnumProperty("Aspect ratio", description, values, defaultValue, {
    widget: "radio",
    role: GenerationParameterRole.AspectRatio
  });
}

export function createResolutionProperty(
  values: readonly string[],
  defaultValue = values[0],
  description = "Output resolution tier."
): Record<string, unknown>
{
  return createEnumProperty("Resolution", description, values, defaultValue, {
    widget: resolveCompactEnumWidget(values),
    role: GenerationParameterRole.Resolution
  });
}

export function createRenderingSpeedProperty(values: readonly string[], defaultValue: string): Record<string, unknown>
{
  return createEnumProperty("Rendering speed", "Controls speed versus rendering quality.", values, defaultValue, {
    widget: "segmented",
    role: GenerationParameterRole.Quality
  });
}

export function createMagicPromptProperty(values: readonly string[], defaultValue: string): Record<string, unknown>
{
  return createEnumProperty("Magic prompt", "Controls automatic prompt enhancement.", values, defaultValue, {
    widget: "segmented"
  });
}

export function createBooleanProperty(title: string, description: string, defaultValue: boolean): Record<string, unknown>
{
  return {
    type: "boolean",
    title,
    description,
    default: defaultValue
  };
}

export function withSemanticRole(
  schema: Record<string, unknown>,
  role?: GenerationParameterRole
): Record<string, unknown>
{
  if (role === undefined)
  {
    return schema;
  }
  return {
    ...schema,
    semantics: { role }
  };
}

export function createSeedProperty(description = "Optional seed for reproducible generation."): Record<string, unknown>
{
  return {
    type: "integer",
    title: "Seed",
    description,
    minimum: 0,
    semantics: { role: GenerationParameterRole.Seed }
  };
}

export function createNegativePromptProperty(): Record<string, unknown>
{
  return {
    type: "string",
    title: "Negative prompt",
    description: "Optional attributes to avoid in the generated image.",
    semantics: { role: GenerationParameterRole.NegativePrompt }
  };
}

export function toBase64(image: MagnificDownloadedImage): string
{
  return image.bytes.toString("base64");
}

export function getRequiredSlotImage(
  context: MagnificSubmitContext,
  role: GenerationInputSlotRole,
  label: string
): MagnificDownloadedImage
{
  const images = context.slotsByRole.get(role) ?? [];
  if (images.length === 0)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, `${label} is required.`);
  }
  return images[0];
}

export function getRequiredSourceImage(context: MagnificSubmitContext): MagnificDownloadedImage
{
  return getRequiredSlotImage(context, GenerationInputSlotRole.Source, SOURCE_IMAGE_REQUIRED_LABEL);
}

export function getOptionalSlotImage(
  context: MagnificSubmitContext,
  role: GenerationInputSlotRole
): MagnificDownloadedImage | undefined
{
  const images = context.slotsByRole.get(role) ?? [];
  return images[0];
}

export function getSlotBase64Images(context: MagnificSubmitContext, role: GenerationInputSlotRole): string[]
{
  const images = context.slotsByRole.get(role) ?? [];
  return images.map(image => toBase64(image));
}

export function getRequiredSlotBase64Images(
  context: MagnificSubmitContext,
  role: GenerationInputSlotRole,
  label: string
): string[]
{
  const images = getSlotBase64Images(context, role);
  if (images.length === 0)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, `${label} is required.`);
  }
  return images;
}

export function readOptionalNumber(parameters: Record<string, unknown>, key: string): number | undefined
{
  const value = parameters[key];
  if (value === undefined || value === null || value === "")
  {
    return undefined;
  }
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : undefined;
}

export function readOptionalBoolean(parameters: Record<string, unknown>, key: string): boolean | undefined
{
  const value = parameters[key];
  return typeof value === "boolean" ? value : undefined;
}

export function readOptionalString<ValueType extends string = string>(
  parameters: Record<string, unknown>,
  key: string
): ValueType | undefined
{
  const value = parameters[key];
  return typeof value === "string" && value.trim().length > 0 ? value as ValueType : undefined;
}

export function getRequiredPrompt(context: MagnificSubmitContext): string
{
  if (context.prompt === undefined || context.prompt.trim().length === 0)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, "A text prompt is required for this model.");
  }
  return context.prompt;
}
