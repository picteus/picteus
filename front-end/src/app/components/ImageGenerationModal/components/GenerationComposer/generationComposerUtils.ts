import { GenerationParameterRole } from "@picteus/shared-core";
import {
  AiModelGenerationInputSlot,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AssetKind,
  GenerationInputSlotRole
} from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { isPlainRecord } from "utils";
import { type GenerationInitialConfigurationType, GenerationService } from "app/services";
import { extractParameterRoles, extractSchemaAndUiSchema } from "../../../RjsfForm/RjsfForm.tsx";


const EMPTY_INITIAL_PARAMETERS: Readonly<Record<string, unknown>> = {};
export const EMPTY_SEED_IMAGES: readonly ImageOrSummary[] = [];

const ROOT_SCHEMA_COMBINATOR_KEYS: readonly string[] =
  [
    "allOf",
    "anyOf",
    "oneOf",
    "dependencies",
    "dependentRequired",
    "if"
  ];

const SLOT_INFERABLE_MODALITIES: ReadonlySet<AiModelModality> = new Set<AiModelModality>(
  [
    AiModelModality.ImageGeneration,
    AiModelModality.ImageEditing,
    AiModelModality.ImageInpainting
  ]
);

const FRAMING_PARAMETER_ROLE_ORDER: readonly GenerationParameterRole[] =
  [
    GenerationParameterRole.Dimensions,
    GenerationParameterRole.AspectRatio,
    GenerationParameterRole.Resolution
  ];

const PIXEL_DIMENSION_PARAMETER_ROLE_ORDER: readonly GenerationParameterRole[] =
  [
    GenerationParameterRole.Width,
    GenerationParameterRole.Height
  ];

const FRAMING_PARAMETER_ROLES: ReadonlySet<GenerationParameterRole> = new Set<GenerationParameterRole>(
  FRAMING_PARAMETER_ROLE_ORDER
);

const PIXEL_DIMENSION_PARAMETER_ROLES: ReadonlySet<GenerationParameterRole> = new Set<GenerationParameterRole>(
  PIXEL_DIMENSION_PARAMETER_ROLE_ORDER
);

const PARAMETER_SECTION_KEYS = [ "required", "framing", "pixelDimensions", "optional" ] as const;

export type ParameterSectionKeyType = (typeof PARAMETER_SECTION_KEYS)[number];

export type ExtractedRjsfSchemaType = ReturnType<typeof extractSchemaAndUiSchema>;

export type DimensionsParametersGroupType =
  {
    readonly framingSection?: ExtractedRjsfSchemaType;
    readonly pixelDimensionsSection?: ExtractedRjsfSchemaType;
    readonly isRequiredGroup: boolean;
  };

export type PartitionedParametersSchemaType =
  {
    readonly requiredSection?: ExtractedRjsfSchemaType;
    readonly dimensionsGroup?: DimensionsParametersGroupType;
    readonly optionalSection?: ExtractedRjsfSchemaType;
  };

export type ParameterSectionsDataType = Record<ParameterSectionKeyType, Record<string, unknown>>;

export type ParameterSectionsValidityType = Record<ParameterSectionKeyType, boolean>;

function getParameterSection(
  partitionedSchema: PartitionedParametersSchemaType | undefined,
  sectionKey: ParameterSectionKeyType
): ExtractedRjsfSchemaType | undefined
{
  switch (sectionKey)
  {
    case "required":
      return partitionedSchema?.requiredSection;
    case "framing":
      return partitionedSchema?.dimensionsGroup?.framingSection;
    case "pixelDimensions":
      return partitionedSchema?.dimensionsGroup?.pixelDimensionsSection;
    case "optional":
      return partitionedSchema?.optionalSection;
  }
}

function pickSectionParameters(
  source: Readonly<Record<string, unknown>>,
  section: ExtractedRjsfSchemaType | undefined
): Record<string, unknown>
{
  if (section === undefined || isPlainRecord(section.schema.properties) === false)
  {
    return {};
  }
  const picked: Record<string, unknown> = {};
  for (const propertyKey of Object.keys(section.schema.properties))
  {
    if (propertyKey in source && source[propertyKey] !== undefined)
    {
      picked[propertyKey] = source[propertyKey];
    }
  }
  return picked;
}

export function buildInitialParameterSectionsData(
  source: Readonly<Record<string, unknown>>,
  partitionedSchema: PartitionedParametersSchemaType | undefined
): ParameterSectionsDataType
{
  return {
    required: pickSectionParameters(source, partitionedSchema?.requiredSection),
    framing: pickSectionParameters(source, partitionedSchema?.dimensionsGroup?.framingSection),
    pixelDimensions: pickSectionParameters(source, partitionedSchema?.dimensionsGroup?.pixelDimensionsSection),
    optional: pickSectionParameters(source, partitionedSchema?.optionalSection)
  };
}

export function buildInitialParameterSectionsValidity(): ParameterSectionsValidityType
{
  return {
    required: true,
    framing: true,
    pixelDimensions: true,
    optional: true
  };
}

export function mergeParameterSectionsData(
  partitionedSchema: PartitionedParametersSchemaType | undefined,
  sectionsData: ParameterSectionsDataType
): Record<string, unknown>
{
  const merged: Record<string, unknown> = {};
  for (const sectionKey of PARAMETER_SECTION_KEYS)
  {
    if (getParameterSection(partitionedSchema, sectionKey) !== undefined)
    {
      Object.assign(merged, sectionsData[sectionKey]);
    }
  }
  return merged;
}

export function areParameterSectionsValid(
  partitionedSchema: PartitionedParametersSchemaType | undefined,
  sectionsValidity: ParameterSectionsValidityType
): boolean
{
  return PARAMETER_SECTION_KEYS.every(
    sectionKey => getParameterSection(partitionedSchema, sectionKey) === undefined || sectionsValidity[sectionKey] === true
  );
}

function extractObjectSection(
  sharedSchemaFields: Record<string, unknown>,
  entries: readonly [ string, unknown ][],
  requiredKeys: readonly string[]
): ExtractedRjsfSchemaType
{
  return extractSchemaAndUiSchema(
    {
      ...sharedSchemaFields,
      type: "object",
      properties: Object.fromEntries(entries),
      ...(requiredKeys.length > 0 ? { required: requiredKeys } : {})
    }
  );
}

function buildInlineRowSection(
  sharedSchemaFields: Record<string, unknown>,
  entries: readonly [ string, unknown ][],
  requiredSet: ReadonlySet<string>,
  roleOrder: readonly GenerationParameterRole[],
  parameterRoles: ReadonlyMap<string, GenerationParameterRole>
): ExtractedRjsfSchemaType | undefined
{
  if (entries.length === 0)
  {
    return undefined;
  }

  const orderedEntries = [ ...entries ].sort(([ firstKey ], [ secondKey ]) =>
  {
    const firstRole = parameterRoles.get(firstKey);
    const secondRole = parameterRoles.get(secondKey);
    const firstIndex = firstRole === undefined ? roleOrder.length : roleOrder.indexOf(firstRole);
    const secondIndex = secondRole === undefined ? roleOrder.length : roleOrder.indexOf(secondRole);
    return firstIndex - secondIndex;
  });
  const requiredKeys = orderedEntries
    .filter(([ propertyKey ]) => requiredSet.has(propertyKey) === true)
    .map(([ propertyKey ]) => propertyKey);

  const extracted = extractObjectSection(sharedSchemaFields, orderedEntries, requiredKeys);
  if (orderedEntries.length < 2)
  {
    return extracted;
  }

  return {
    schema: extracted.schema,
    uiSchema:
      {
        ...extracted.uiSchema,
        "ui:options":
          {
            ...(isPlainRecord(extracted.uiSchema["ui:options"]) === true ? extracted.uiSchema["ui:options"] : {}),
            gridCols: orderedEntries.length
          }
      }
  };
}

export function partitionParametersSchema(
  rawParameters: Record<string, unknown> | undefined
): PartitionedParametersSchemaType | undefined
{
  if (rawParameters === undefined)
  {
    return undefined;
  }

  const rawProperties = rawParameters.properties;
  const hasRootCombinator = ROOT_SCHEMA_COMBINATOR_KEYS.some(combinatorKey => combinatorKey in rawParameters);
  if (isPlainRecord(rawProperties) === false || hasRootCombinator === true)
  {
    return {
      requiredSection: extractSchemaAndUiSchema(rawParameters)
    };
  }

  const requiredSet = new Set<string>(
    Array.isArray(rawParameters.required) === true
      ? rawParameters.required.filter((entry): entry is string => typeof entry === "string")
      : []
  );

  const parameterRoles = extractParameterRoles(rawParameters);
  const allEntries = Object.entries(rawProperties);
  const framingEntries: [ string, unknown ][] = [];
  const pixelDimensionEntries: [ string, unknown ][] = [];
  for (const entry of allEntries)
  {
    const role = parameterRoles.get(entry[0]);
    if (role !== undefined && FRAMING_PARAMETER_ROLES.has(role) === true)
    {
      framingEntries.push(entry);
    }
    else if (role !== undefined && PIXEL_DIMENSION_PARAMETER_ROLES.has(role) === true)
    {
      pixelDimensionEntries.push(entry);
    }
  }

  const shouldGroupSizingEntries = framingEntries.length + pixelDimensionEntries.length >= 2;
  const groupedSizingKeys = new Set<string>(
    shouldGroupSizingEntries === true
      ? [ ...framingEntries, ...pixelDimensionEntries ].map(([ propertyKey ]) => propertyKey)
      : []
  );

  const requiredEntries: [ string, unknown ][] = [];
  const optionalEntries: [ string, unknown ][] = [];
  for (const [ propertyKey, propertySchema ] of allEntries)
  {
    if (groupedSizingKeys.has(propertyKey) === true)
    {
      continue;
    }
    if (requiredSet.has(propertyKey) === true)
    {
      requiredEntries.push([ propertyKey, propertySchema ]);
    }
    else
    {
      optionalEntries.push([ propertyKey, propertySchema ]);
    }
  }

  if (requiredEntries.length === 0 && optionalEntries.length === 0 && shouldGroupSizingEntries === false)
  {
    return undefined;
  }

  const { properties: _ignoredProperties, required: _ignoredRequired, ...sharedSchemaFields } = rawParameters;
  const requiredSection = requiredEntries.length > 0
    ? extractObjectSection(
      sharedSchemaFields,
      requiredEntries,
      requiredEntries.map(([ propertyKey ]) => propertyKey)
    )
    : undefined;

  let dimensionsGroup: DimensionsParametersGroupType | undefined = undefined;
  if (shouldGroupSizingEntries === true)
  {
    const framingSection = buildInlineRowSection(
      sharedSchemaFields,
      framingEntries,
      requiredSet,
      FRAMING_PARAMETER_ROLE_ORDER,
      parameterRoles
    );
    const pixelDimensionsSection = buildInlineRowSection(
      sharedSchemaFields,
      pixelDimensionEntries,
      requiredSet,
      PIXEL_DIMENSION_PARAMETER_ROLE_ORDER,
      parameterRoles
    );
    const isRequiredGroup = [ ...framingEntries, ...pixelDimensionEntries ]
      .some(([ propertyKey ]) => requiredSet.has(propertyKey) === true);

    dimensionsGroup =
      {
        framingSection,
        pixelDimensionsSection,
        isRequiredGroup
      };
  }

  const optionalSection = optionalEntries.length > 0
    ? extractObjectSection(sharedSchemaFields, optionalEntries, [])
    : undefined;

  return {
    requiredSection,
    dimensionsGroup,
    optionalSection
  };
}

function isCarriedOverValueCompatible(value: unknown, targetPropertySchema: unknown): boolean
{
  if (isPlainRecord(targetPropertySchema) === false)
  {
    return false;
  }
  if (Array.isArray(targetPropertySchema.enum) === true && targetPropertySchema.enum.includes(value) === false)
  {
    return false;
  }
  if (
    Array.isArray(targetPropertySchema.oneOf) === true
    && targetPropertySchema.oneOf.length > 0
    && targetPropertySchema.oneOf.every(branch => isPlainRecord(branch) === true && "const" in branch) === true
  )
  {
    const isAllowedConstValue = targetPropertySchema.oneOf.some(
      branch => (branch as Record<string, unknown>).const === value
    );
    if (isAllowedConstValue === false)
    {
      return false;
    }
  }
  const expectedType = targetPropertySchema.type;
  if (expectedType === "string" && typeof value !== "string")
  {
    return false;
  }
  if (expectedType === "boolean" && typeof value !== "boolean")
  {
    return false;
  }
  if (expectedType === "integer" && (typeof value !== "number" || Number.isInteger(value) === false))
  {
    return false;
  }
  if (expectedType === "number" && typeof value !== "number")
  {
    return false;
  }
  if (typeof value === "number")
  {
    if (typeof targetPropertySchema.minimum === "number" && value < targetPropertySchema.minimum)
    {
      return false;
    }
    if (typeof targetPropertySchema.maximum === "number" && value > targetPropertySchema.maximum)
    {
      return false;
    }
  }
  return true;
}

export function carryOverParametersByRole(
  previousParametersSchema: Record<string, unknown> | undefined,
  nextParametersSchema: Record<string, unknown> | undefined,
  previousValues: Record<string, unknown>
): Record<string, unknown>
{
  if (previousParametersSchema === undefined || nextParametersSchema === undefined)
  {
    return {};
  }
  const previousRoles = extractParameterRoles(previousParametersSchema);
  const nextRoles = extractParameterRoles(nextParametersSchema);
  if (previousRoles.size === 0 || nextRoles.size === 0)
  {
    return {};
  }

  const valuesByRole = new Map<GenerationParameterRole, unknown>();
  for (const [ propertyName, role ] of previousRoles.entries())
  {
    const value = previousValues[propertyName];
    if (value !== undefined)
    {
      valuesByRole.set(role, value);
    }
  }

  const nextProperties = nextParametersSchema.properties;
  if (isPlainRecord(nextProperties) === false)
  {
    return {};
  }

  const carriedOver: Record<string, unknown> = {};
  for (const [ propertyName, role ] of nextRoles.entries())
  {
    if (valuesByRole.has(role) === false)
    {
      continue;
    }
    const candidateValue = valuesByRole.get(role);
    const targetPropertySchema = nextProperties[propertyName];
    if (isCarriedOverValueCompatible(candidateValue, targetPropertySchema) === true)
    {
      carriedOver[propertyName] = candidateValue;
    }
  }
  return carriedOver;
}

export function buildInitialSlotImageIds(
  specification: AiModelImageGenerationSpecification | undefined,
  seedImages: readonly ImageOrSummary[]
): Record<string, string[]>
{
  const preferredSlot = GenerationService.findPreferredSeedSlot(specification, seedImages);
  if (preferredSlot === undefined)
  {
    return {};
  }
  return {
    [preferredSlot.id]: seedImages.slice(0, preferredSlot.maximumCount).map(image => image.id)
  };
}

export function areModalitiesSlotInferable(modalities: readonly AiModelModality[]): boolean
{
  return modalities.length > 0 && modalities.every(modality => SLOT_INFERABLE_MODALITIES.has(modality) === true);
}

export function inferGenerationModality(
  modalities: readonly AiModelModality[],
  inputSlots: readonly AiModelGenerationInputSlot[] | undefined,
  slotImageIds: Readonly<Record<string, readonly string[]>>
): AiModelModality | null
{
  if (modalities.length === 0)
  {
    return null;
  }

  let hasMaskImage = false;
  let hasSourceOrReferenceImage = false;
  for (const slot of inputSlots ?? [])
  {
    if ((slotImageIds[slot.id]?.length ?? 0) === 0)
    {
      continue;
    }
    if (slot.role === GenerationInputSlotRole.Mask)
    {
      hasMaskImage = true;
    }
    else if (slot.role === GenerationInputSlotRole.Source || slot.role === GenerationInputSlotRole.Reference)
    {
      hasSourceOrReferenceImage = true;
    }
  }

  if (hasMaskImage === true && modalities.includes(AiModelModality.ImageInpainting) === true)
  {
    return AiModelModality.ImageInpainting;
  }
  if (hasSourceOrReferenceImage === true && modalities.includes(AiModelModality.ImageEditing) === true)
  {
    return AiModelModality.ImageEditing;
  }
  if (modalities.includes(AiModelModality.ImageGeneration) === true)
  {
    return AiModelModality.ImageGeneration;
  }
  return modalities[0];
}

export function buildInitialSlotImageIdsFromJob(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationInitialConfigurationType
): Record<string, string[]>
{
  const result: Record<string, string[]> = {};
  const declaredSlotsById = new Map(
    (specification?.inputSlots ?? []).map(slot => [ slot.id, slot ])
  );

  for (const jobSlot of initialJob.inputSlots ?? [])
  {
    const declaredSlot = declaredSlotsById.get(jobSlot.slotId);
    if (declaredSlot === undefined)
    {
      continue;
    }
    const imageIds = jobSlot.assets
      .filter(asset => asset.kind === AssetKind.Image)
      .map(asset => asset.id)
      .slice(0, declaredSlot.maximumCount);
    if (imageIds.length > 0)
    {
      result[declaredSlot.id] = imageIds;
    }
  }
  return result;
}

export function resolveInitialParameters(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationInitialConfigurationType | undefined,
  isInitialModelAvailable: boolean
): Readonly<Record<string, unknown>>
{
  if (initialJob === undefined || isInitialModelAvailable === false)
  {
    return EMPTY_INITIAL_PARAMETERS;
  }

  const rawSchema = specification?.parameters as Record<string, unknown> | undefined;
  const schemaProperties = isPlainRecord(rawSchema?.properties) === true
    ? rawSchema.properties
    : undefined;

  const resolved: Record<string, unknown> = {};
  if (isPlainRecord(initialJob.parameters) === true)
  {
    for (const [ key, value ] of Object.entries(initialJob.parameters))
    {
      if (value === undefined)
      {
        continue;
      }
      if (schemaProperties === undefined)
      {
        resolved[key] = value;
      }
      else if (key in schemaProperties && isCarriedOverValueCompatible(value, schemaProperties[key]) === true)
      {
        resolved[key] = value;
      }
    }
  }

  if (initialJob.textualPrompt !== undefined && initialJob.textualPrompt.length > 0 && rawSchema !== undefined)
  {
    const parameterRoles = extractParameterRoles(rawSchema);
    for (const [ propertyName, role ] of parameterRoles.entries())
    {
      if (role === GenerationParameterRole.Prompt && resolved[propertyName] === undefined)
      {
        resolved[propertyName] = initialJob.textualPrompt;
        break;
      }
    }
  }

  return Object.keys(resolved).length > 0 ? resolved : EMPTY_INITIAL_PARAMETERS;
}

export function resolveInitialOutputCount(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationInitialConfigurationType | undefined,
  isInitialModelAvailable: boolean
): number
{
  if (initialJob === undefined || isInitialModelAvailable === false)
  {
    return 1;
  }
  const maximumOutputCount = specification?.output?.maximumCount ?? 1;
  return Math.min(Math.max(1, initialJob.outputCount ?? 1), maximumOutputCount);
}

export function resolveInitialOutputFormat(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationInitialConfigurationType | undefined,
  isInitialModelAvailable: boolean
): string | null
{
  if (initialJob === undefined || isInitialModelAvailable === false || initialJob.outputFormat === undefined)
  {
    return null;
  }
  const supportedFormats = specification?.output?.formats ?? [];
  return supportedFormats.some(format => format === initialJob.outputFormat) === true ? initialJob.outputFormat : null;
}
