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

export interface MagnificModelDescriptor
{

  readonly technicalId: MagnificModelTechnicalId;

  readonly executionMode: GenerationExecutionMode;

  readonly prompt?: { readonly required: boolean; readonly maximumLength?: number };

  readonly inputSlots: readonly AiModelGenerationInputSlot[];

  readonly parameters?: Record<string, unknown>;

  readonly resolveRecipeModelTag: (request: ImageGenerationRequest) => string;

  readonly submit: (context: MagnificSubmitContext) => Promise<MagnificTaskStatus>;

  readonly poll?: (client: MagnificClient, taskId: string) => Promise<MagnificTaskStatus>;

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

export function createIntegerRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue: number
): Record<string, unknown>
{
  return {
    type: "integer",
    title,
    description,
    minimum,
    maximum,
    default: defaultValue,
    ui: { widget: "range" }
  };
}

export function createNumberRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue: number
): Record<string, unknown>
{
  return {
    type: "number",
    title,
    description,
    minimum,
    maximum,
    default: defaultValue
  };
}

export function createEnumProperty(
  title: string,
  description: string,
  values: readonly (string | number)[],
  defaultValue?: string | number,
  isInlineRadio = false
): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: typeof values[0] === "number" ? "integer" : "string",
      title,
      description,
      enum: [ ...values ]
    };
  if (defaultValue !== undefined)
  {
    schema["default"] = defaultValue;
  }
  if (isInlineRadio === true)
  {
    schema["ui"] = { widget: "radio", inline: true };
  }
  return schema;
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

export function withSemanticRole(schema: Record<string, unknown>, role: GenerationParameterRole): Record<string, unknown>
{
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
