import { Buffer } from "node:buffer";

import {
  type AiModelGenerationInputSlot,
  AssetKind,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  ImageFormat,
  type ImageGenerationRequest
} from "@picteus/extension-sdk";

import { type BflClient, type BflModelTechnicalId, type BflSubmitResult } from "./bflClient.js";
import type { components } from "./generated/bflOpenApi.js";


export interface BflDownloadedImage
{

  readonly imageId: string;

  readonly bytes: Buffer;

}

export interface BflSubmitContext
{

  readonly client: BflClient;

  readonly request: ImageGenerationRequest;

  readonly parameters: Record<string, unknown>;

  readonly prompt?: string;

  readonly slotsByRole: ReadonlyMap<GenerationInputSlotRole, readonly BflDownloadedImage[]>;

}

export interface BflRecipeUiField
{

  readonly key: string;

  readonly label: string;

  readonly isMultiline?: boolean;

  readonly unit?: string;

  readonly role?: GenerationParameterRole;

}

export interface BflModelDescriptor
{

  readonly technicalId: BflModelTechnicalId;

  readonly prompt?: { readonly required: boolean };

  readonly inputSlots: readonly AiModelGenerationInputSlot[];

  readonly outputFormats?: readonly ImageFormat[];

  readonly parameters?: Record<string, unknown>;

  readonly recipeModelTag: string;

  readonly submit: (context: BflSubmitContext) => Promise<BflSubmitResult>;

}

export const SOURCE_SLOT_ID = "source";
export const REFERENCE_SLOT_ID = "reference";
export const MASK_SLOT_ID = "mask";
export const CHARACTER_SLOT_ID = "character";

export const SOURCE_IMAGE_REQUIRED_LABEL = "A source image";
export const DEFAULT_SAFETY_TOLERANCE = 2;
export const BFL_STANDARD_SAFETY_MAXIMUM_FLUX_3 = 4 as const;
export const BFL_STANDARD_SAFETY_MAXIMUM_FLUX_2 = 5 as const;
export const BFL_STANDARD_SAFETY_MAXIMUM_FLUX_1 = 6 as const;
export const BFL_LATEST_VERSION = "latest" as const;

export type BflStandardSafetyMaximum =
  | typeof BFL_STANDARD_SAFETY_MAXIMUM_FLUX_3
  | typeof BFL_STANDARD_SAFETY_MAXIMUM_FLUX_2
  | typeof BFL_STANDARD_SAFETY_MAXIMUM_FLUX_1;

export const BFL_JPEG_PNG_FORMATS: readonly ImageFormat[] = [ ImageFormat.Jpeg, ImageFormat.Png ];
export const BFL_ALL_OUTPUT_FORMATS: readonly ImageFormat[] = [ ImageFormat.Jpeg, ImageFormat.Png, ImageFormat.Webp ];

export const PARAMETER_KEYS =
  {
    aspectRatio: "aspectRatio",
    autoCrop: "autoCrop",
    bottom: "bottom",
    dilatePixels: "dilatePixels",
    disablePup: "disablePup",
    grounding: "grounding",
    guidance: "guidance",
    height: "height",
    imagePromptStrength: "imagePromptStrength",
    left: "left",
    mode: "mode",
    prompt: "prompt",
    promptUpsampling: "promptUpsampling",
    raw: "raw",
    referenceOffsetX: "referenceOffsetX",
    referenceOffsetY: "referenceOffsetY",
    resolution: "resolution",
    right: "right",
    safetyTolerance: "safetyTolerance",
    seed: "seed",
    steps: "steps",
    top: "top",
    upsampledPrompt: "upsampledPrompt",
    width: "width"
  } as const;

export const STANDARD_ASPECT_RATIOS: readonly string[] =
  [
    "21:9",
    "2:1",
    "16:9",
    "3:2",
    "7:5",
    "4:3",
    "5:4",
    "1:1",
    "4:5",
    "3:4",
    "5:7",
    "2:3",
    "9:16",
    "1:2",
    "9:21"
  ];

export function createRecipeTag(modelSlug: string): string
{
  return `black-forest-labs/${modelSlug}`;
}

export function createObjectSchema(
  properties: Record<string, unknown>,
  required: readonly string[] = []
): Record<string, unknown>
{
  return GenerationApiHelper.createParametersSchema(properties, required);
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

export function createReferenceSlot(
  minimumCount: number,
  maximumCount: number,
  description: string,
  label = "Reference images"
): AiModelGenerationInputSlot
{
  return createSlot(REFERENCE_SLOT_ID, label, GenerationInputSlotRole.Reference, minimumCount, maximumCount, description);
}

export function createMaskSlot(minimumCount: number, description: string): AiModelGenerationInputSlot
{
  return createSlot(MASK_SLOT_ID, "Mask image", GenerationInputSlotRole.Mask, minimumCount, 1, description);
}

export function createCharacterSlot(description: string): AiModelGenerationInputSlot
{
  return createSlot(CHARACTER_SLOT_ID, "Person image", GenerationInputSlotRole.Character, 1, 1, description);
}

const BFL_ENUM_LABELS: Readonly<Record<string, string>> =
  {
    "768sq": "768 px",
    auto: "Auto",
    fast: "Fast",
    fhd: "FHD",
    force: "Force",
    hd: "HD",
    high: "High",
    match_first_image: "Match first image",
    match_input: "Match input",
    off: "Off",
    qhd: "QHD",
    quality: "Quality",
    uhd: "UHD"
  };

function formatBflEnumLabel(value: string): string
{
  const explicitLabel = BFL_ENUM_LABELS[value];
  if (explicitLabel !== undefined)
  {
    return explicitLabel;
  }
  const kiloMatch = /^(\d+(?:\.\d+)?)k$/i.exec(value);
  if (kiloMatch !== null)
  {
    return `${kiloMatch[1]}K`;
  }
  return value;
}

function buildEnumConstraint(values: readonly string[]): Record<string, unknown>
{
  const labeledOptions = values.map(value => ({ const: value, title: formatBflEnumLabel(value) }));
  if (labeledOptions.every(option => option.title === option.const) === true)
  {
    return { enum: [ ...values ] };
  }
  return { oneOf: labeledOptions };
}

export function createAspectRatioProperty(
  values: readonly string[],
  defaultValue?: string,
  description = "Output aspect ratio."
): Record<string, unknown>
{
  return createEnumProperty("Aspect ratio", description, values, defaultValue, {
    widget: "radio",
    role: GenerationParameterRole.AspectRatio
  });
}

export function createSeedProperty(maximum?: number): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: "integer",
      title: "Seed",
      description: "Optional seed for reproducible generation.",
      minimum: 0,
      semantics: { role: GenerationParameterRole.Seed }
    };
  if (maximum !== undefined)
  {
    schema["maximum"] = maximum;
  }
  return schema;
}

export function createSafetyToleranceProperty(
  standardMaximum: BflStandardSafetyMaximum = BFL_STANDARD_SAFETY_MAXIMUM_FLUX_1
): Record<string, unknown>
{
  const policySuffix = standardMaximum < BFL_STANDARD_SAFETY_MAXIMUM_FLUX_1
    ? ` Capped at ${standardMaximum} without an approved organization moderation policy.`
    : "";
  return {
    type: "integer",
    title: "Safety tolerance",
    description: `Harm moderation tolerance from 0 (strictest) to 6 (least strict).${policySuffix}`,
    minimum: 0,
    maximum: BFL_STANDARD_SAFETY_MAXIMUM_FLUX_1,
    default: DEFAULT_SAFETY_TOLERANCE,
    semantics: { role: GenerationParameterRole.SafetyTolerance }
  };
}

export function createPromptUpsamplingProperty(
  defaultValue = false,
  description = "Automatically enrich the prompt for more creative generation."
): Record<string, unknown>
{
  return createBooleanProperty(
    "Prompt upsampling",
    description,
    defaultValue,
    GenerationParameterRole.PromptEnhancement
  );
}

export interface BflDimensionPropertiesOptions
{

  readonly widthDescription: string;

  readonly heightDescription: string;

  readonly minimum: number;

  readonly maximum?: number;

  readonly defaultWidth?: number;

  readonly defaultHeight?: number;

  readonly multipleOf?: number;

}

export function createDimensionProperties(options: BflDimensionPropertiesOptions): Record<string, Record<string, unknown>>
{
  return {
    [PARAMETER_KEYS.width]: createIntegerProperty(
      "Width",
      options.widthDescription,
      options.minimum,
      options.maximum,
      options.defaultWidth,
      options.multipleOf,
      GenerationParameterRole.Width
    ),
    [PARAMETER_KEYS.height]: createIntegerProperty(
      "Height",
      options.heightDescription,
      options.minimum,
      options.maximum,
      options.defaultHeight,
      options.multipleOf,
      GenerationParameterRole.Height
    )
  };
}

function applySemanticRole(schema: Record<string, unknown>, role?: GenerationParameterRole): Record<string, unknown>
{
  if (role !== undefined)
  {
    schema["semantics"] = { role };
  }
  return schema;
}

export function createIntegerProperty(
  title: string,
  description: string,
  minimum?: number,
  maximum?: number,
  defaultValue?: number,
  multipleOf?: number,
  role?: GenerationParameterRole
): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: "integer",
      title,
      description
    };
  if (minimum !== undefined)
  {
    schema["minimum"] = minimum;
  }
  if (maximum !== undefined)
  {
    schema["maximum"] = maximum;
  }
  if (defaultValue !== undefined)
  {
    schema["default"] = defaultValue;
  }
  if (multipleOf !== undefined)
  {
    schema["multipleOf"] = multipleOf;
  }
  return applySemanticRole(schema, role);
}

export function createIntegerRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue?: number,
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
      ui: { widget: "range" }
    };
  if (defaultValue !== undefined)
  {
    schema["default"] = defaultValue;
  }
  return applySemanticRole(schema, role);
}

export function createNumberRangeProperty(
  title: string,
  description: string,
  minimum: number,
  maximum: number,
  defaultValue?: number,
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
      maximum
    };
  if (defaultValue !== undefined)
  {
    schema["default"] = defaultValue;
  }
  if (multipleOf !== undefined)
  {
    schema["multipleOf"] = multipleOf;
  }
  return applySemanticRole(schema, role);
}

export interface BflEnumPropertyOptions
{

  readonly widget?: "radio" | "segmented";

  readonly role?: GenerationParameterRole;

}

export function createEnumProperty(
  title: string,
  description: string,
  values: readonly string[],
  defaultValue?: string,
  options: BflEnumPropertyOptions = {}
): Record<string, unknown>
{
  const schema: Record<string, unknown> =
    {
      type: "string",
      title,
      description,
      ...buildEnumConstraint(values)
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
  return applySemanticRole(schema, options.role);
}

export function createBooleanProperty(
  title: string,
  description: string,
  defaultValue: boolean,
  role?: GenerationParameterRole
): Record<string, unknown>
{
  return applySemanticRole(
    {
      type: "boolean",
      title,
      description,
      default: defaultValue
    },
    role
  );
}

export function getRequiredPrompt(context: BflSubmitContext): string
{
  const trimmedPrompt = context.prompt?.trim();
  if (trimmedPrompt === undefined || trimmedPrompt.length === 0)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, "A non-empty prompt is required for this model.");
  }
  return trimmedPrompt;
}

export function getOptionalSlotImage(
  context: BflSubmitContext,
  role: GenerationInputSlotRole
): BflDownloadedImage | undefined
{
  const images = context.slotsByRole.get(role);
  return images !== undefined && images.length > 0 ? images[0] : undefined;
}

export function getRequiredSlotImage(
  context: BflSubmitContext,
  role: GenerationInputSlotRole,
  label: string
): BflDownloadedImage
{
  const image = getOptionalSlotImage(context, role);
  if (image === undefined)
  {
    throw new GenerationError(GenerationErrorCode.InvalidParameters, `${label} is required for this model.`);
  }
  return image;
}

export function getSlotBase64Images(
  context: BflSubmitContext,
  role: GenerationInputSlotRole
): string[]
{
  const images = context.slotsByRole.get(role) ?? [];
  return images.map(image => toBase64(image));
}

export function toBase64(image: BflDownloadedImage): string
{
  return image.bytes.toString("base64");
}

export function readOptionalString(parameters: Record<string, unknown>, key: string): string | undefined
{
  const value = parameters[key];
  if (typeof value === "string" && value.trim().length > 0)
  {
    return value.trim();
  }
  return undefined;
}

export function readOptionalNumber(parameters: Record<string, unknown>, key: string): number | undefined
{
  const value = parameters[key];
  if (typeof value === "number" && Number.isFinite(value) === true)
  {
    return value;
  }
  return undefined;
}

export function readOptionalBoolean(parameters: Record<string, unknown>, key: string): boolean | undefined
{
  const value = parameters[key];
  if (typeof value === "boolean")
  {
    return value;
  }
  return undefined;
}

export function mapOutputFormatToBflFormat(format?: ImageFormat): components["schemas"]["OutputFormat"] | undefined
{
  if (format === ImageFormat.Jpeg)
  {
    return "jpeg";
  }
  if (format === ImageFormat.Png)
  {
    return "png";
  }
  if (format === ImageFormat.Webp)
  {
    return "webp";
  }
  return undefined;
}

export function mapOutputFormatToJpegPng(format?: ImageFormat): "jpeg" | "png" | undefined
{
  if (format === ImageFormat.Jpeg)
  {
    return "jpeg";
  }
  if (format === ImageFormat.Png)
  {
    return "png";
  }
  return undefined;
}

export function buildCommonGenerationFields(context: BflSubmitContext): {
  readonly seed: number | undefined;
  readonly safety_tolerance: number | undefined;
  readonly output_format: components["schemas"]["OutputFormat"] | undefined;
}
{
  return {
    seed: readOptionalNumber(context.parameters, PARAMETER_KEYS.seed),
    safety_tolerance: readOptionalNumber(context.parameters, PARAMETER_KEYS.safetyTolerance),
    output_format: mapOutputFormatToBflFormat(context.request.outputFormat)
  };
}

export interface BflDimensionConstraints
{

  readonly modelLabel: string;

  readonly minimumArea?: number;

  readonly maximumArea: number;

  readonly maximumAspectRatio?: number;

}

export function validateDimensionArea(
  width: number,
  height: number,
  constraints: BflDimensionConstraints
): void
{
  const messagePrefix = `Output dimensions (${width}×${height}) for ${constraints.modelLabel}`;
  const pixelArea = width * height;
  if (constraints.minimumArea !== undefined && pixelArea < constraints.minimumArea)
  {
    throw new GenerationError(
      GenerationErrorCode.InvalidParameters,
      `${messagePrefix} must be at least ${constraints.minimumArea.toLocaleString("en-US")} pixels.`
    );
  }
  if (pixelArea > constraints.maximumArea)
  {
    throw new GenerationError(
      GenerationErrorCode.InvalidParameters,
      `${messagePrefix} must not exceed ${constraints.maximumArea.toLocaleString("en-US")} pixels.`
    );
  }
  if (constraints.maximumAspectRatio !== undefined)
  {
    const aspectRatio = Math.max(width, height) / Math.min(width, height);
    if (aspectRatio > constraints.maximumAspectRatio)
    {
      throw new GenerationError(
        GenerationErrorCode.InvalidParameters,
        `${messagePrefix} must have an aspect ratio within ${constraints.maximumAspectRatio}:1.`
      );
    }
  }
}

export function validateOptionalPairedDimensions(
  width: number | undefined,
  height: number | undefined,
  constraints: BflDimensionConstraints
): void
{
  if (width === undefined && height === undefined)
  {
    return;
  }
  if (width === undefined || height === undefined)
  {
    throw new GenerationError(
      GenerationErrorCode.InvalidParameters,
      `Both width and height must be provided together for ${constraints.modelLabel}.`
    );
  }
  validateDimensionArea(width, height, constraints);
}

export function assignIndexedInputImages(
  target: Record<string, unknown>,
  encodedImages: readonly string[],
  maximumImages: number
): void
{
  const count = Math.min(encodedImages.length, maximumImages);
  for (let imageIndex = 0; imageIndex < count; imageIndex++)
  {
    const fieldName = imageIndex === 0 ? "input_image" : `input_image_${imageIndex + 1}`;
    target[fieldName] = encodedImages[imageIndex];
  }
}
