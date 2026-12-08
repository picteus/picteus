import {
  BadgeVariant,
  boolean,
  BooleanRepresentation,
  collapsibleGroup,
  createUiContainer,
  dimensions,
  flowing,
  identifier,
  imageRef,
  numberUnbounded,
  ratio,
  string,
  StringRepresentation,
  strings,
  stringUrl,
  table,
  tableColumn,
  TableColumnAlign,
  TableColumnWidthMode,
  tableRow,
  type TableRow,
  TextIntensity,
  TextWeight,
  timestamp,
  type UiContainer,
  type UiElement
} from "@picteus/extension-sdk";


interface MagnificFileThumbnail
{

  readonly url?: string;
  readonly width?: number;
  readonly height?: number;

}

interface MagnificCreationEnhancer
{

  readonly style?: string;
  readonly applied?: boolean;
  readonly fallback?: boolean;
  readonly request_id?: string;

}

interface MagnificCreationSourceMetadata
{

  readonly mode?: string;
  readonly seed?: number | string;
  readonly prompt?: string;

}

interface MagnificCreationProperties
{

  readonly ratio?: number;
  readonly blurhash?: string;

}

interface MagnificCreationConversions
{

  readonly svg?: string | null;
  readonly png?: string | null;

}

interface MagnificModel
{

  readonly slug?: string;
  readonly name?: string;
  readonly icon?: string;

}

interface MagnificFileOwner
{

  readonly user_id?: number;
  readonly avatar?: string;
  readonly display_name?: string;
  readonly email?: string;
  readonly username?: string;

}

interface MagnificCreationMetadata
{

  readonly mode?: string;
  readonly seed?: string | number;
  readonly slug?: string;
  readonly tags?: unknown[];
  readonly index?: number;
  readonly width?: number;
  readonly height?: number;
  readonly prompt?: string;
  readonly service?: string;
  readonly task_id?: string;
  readonly enhancer?: MagnificCreationEnhancer;
  readonly iqsTaskId?: string;
  readonly modelName?: string;
  readonly modifiers?: unknown[];
  readonly unlimited?: boolean;
  readonly expectTime?: number;
  readonly request_id?: string;
  readonly resolution?: string;
  readonly aspectRatio?: string;
  readonly client_type?: string;
  readonly elapsedTime?: number;
  readonly inputPrompt?: string;
  readonly outputWidth?: number;
  readonly smartPrompt?: boolean;
  readonly content_slot?: unknown;
  readonly outputHeight?: number;
  readonly requestedMode?: string;
  readonly thinkingLevel?: string;
  readonly transactionId?: string;
  readonly queue_priority?: number;
  readonly imageReferences?: unknown[];
  readonly source_metadata?: MagnificCreationSourceMetadata;
  readonly credits_consumed?: unknown[];
  readonly projects_folder_reference?: string;
  readonly projects_project_reference?: string;

}

interface MagnificCreation
{

  readonly id?: number;
  readonly identifier?: string;
  readonly family?: string;
  readonly tool?: string;
  readonly metadata?: MagnificCreationMetadata;
  readonly model?: MagnificModel;
  readonly url?: string;
  readonly raw?: unknown;
  readonly stored?: boolean;
  readonly folder?: unknown;
  readonly properties?: MagnificCreationProperties;
  readonly preview?: string;
  readonly large_preview?: string;
  readonly display?: unknown;
  readonly public?: number;
  readonly is_last?: number;
  readonly nsfw?: boolean;
  readonly created_at?: string;
  readonly date_for_humans?: string;
  readonly persisted?: boolean;
  readonly is_watermarked?: boolean;
  readonly status?: string;
  readonly user_id?: number;
  readonly job?: unknown;
  readonly conversions?: MagnificCreationConversions;
  readonly expectTime?: number;
  readonly visible?: number;
  readonly webUrl?: string;
  readonly folder_reference?: string;
  readonly user_tags?: unknown[];

}

interface MagnificFile
{

  readonly id?: number;
  readonly name?: string;
  readonly reference?: string;
  readonly user_id?: number;
  readonly created_at?: string;
  readonly updated_at?: string;
  readonly deleted_at?: string | null;
  readonly file_type_id?: number;
  readonly origin?: string;
  readonly is_external?: boolean;
  readonly thumbnail?: MagnificFileThumbnail;
  readonly download_url?: string;
  readonly external_id?: string;
  readonly file_size?: number;
  readonly folder_id?: number;
  readonly tool_name?: string;
  readonly tool_file_type?: string;
  readonly creation?: MagnificCreation;
  readonly shared?: boolean;
  readonly folder_name?: string;
  readonly folder_reference?: string;
  readonly meta?: unknown;
  readonly owner?: MagnificFileOwner;
  readonly reactions?: unknown[];
  readonly comments_count?: number;
  readonly is_container?: boolean;
  readonly user_tags?: unknown[];

}

const FIRST_COLUMN_OPTIONS =
  {
    modifiers: { weight: TextWeight.heavy, intensity: TextIntensity.low }
  };

const COPYABLE_OPTIONS =
  {
    modifiers: { copyable: true }
  };

const MULTILINE_OPTIONS =
  {
    ...COPYABLE_OPTIONS,
    representation: StringRepresentation.multiline
  };

const COMMON_TABLE_OPTIONS =
  {
    withRowSeparators: true,
    columns:
      [
        tableColumn({ align: TableColumnAlign.left, width: 25, widthMode: TableColumnWidthMode.maximum }),
        tableColumn({ align: TableColumnAlign.left })
      ]
  };

const REFERENCE_IMAGE_EDGE = 75;

const REFERENCE_IMAGE_URL_KEYS: readonly string[] = [ "url", "src", "preview", "thumbnail", "image_url", "imageUrl" ];

const DIRECT_PARAMETER_DEFINITIONS: ReadonlyArray<{
  readonly key: string;
  readonly label: string;
  readonly kind: "multiline" | "identifier" | "string" | "number" | "pixels";
}> =
  [
    { key: "prompt", label: "Prompt", kind: "multiline" },
    { key: "model", label: "Model", kind: "identifier" },
    { key: "engine", label: "Engine", kind: "string" },
    { key: "scaleFactor", label: "Scale Factor", kind: "string" },
    { key: "optimizedFor", label: "Optimized For", kind: "string" },
    { key: "creativity", label: "Creativity", kind: "number" },
    { key: "hdr", label: "HDR", kind: "number" },
    { key: "resemblance", label: "Resemblance", kind: "number" },
    { key: "fractality", label: "Fractality", kind: "number" },
    { key: "left", label: "Left", kind: "pixels" },
    { key: "right", label: "Right", kind: "pixels" },
    { key: "top", label: "Top", kind: "pixels" },
    { key: "bottom", label: "Bottom", kind: "pixels" }
  ];

function isRecord(value: unknown): value is Record<string, unknown>
{
  return typeof value === "object" && value !== null && Array.isArray(value) === false;
}

function normalizeNonEmptyString(value: unknown): string | undefined
{
  if (typeof value !== "string")
  {
    return undefined;
  }
  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function normalizeSeed(value: unknown): string | undefined
{
  if (typeof value === "number")
  {
    if (Number.isFinite(value) === false || value === -1)
    {
      return undefined;
    }
    return String(value);
  }
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue === undefined || normalizedValue === "-1")
  {
    return undefined;
  }
  return normalizedValue;
}

function parseFiniteNumber(value: unknown): number | undefined
{
  if (typeof value === "number")
  {
    return Number.isFinite(value) === true ? value : undefined;
  }
  if (typeof value === "string")
  {
    const trimmedValue = value.trim();
    if (trimmedValue.length === 0)
    {
      return undefined;
    }
    const parsedNumber = Number(trimmedValue);
    return Number.isFinite(parsedNumber) === true ? parsedNumber : undefined;
  }
  return undefined;
}

function parsePositiveInteger(value: unknown): number | undefined
{
  const parsedNumber = parseFiniteNumber(value);
  if (parsedNumber === undefined || parsedNumber <= 0 || Number.isInteger(parsedNumber) === false)
  {
    return undefined;
  }
  return parsedNumber;
}

function parseAspectRatio(value: unknown): number | undefined
{
  if (typeof value === "number")
  {
    return Number.isFinite(value) === true && value > 0 ? value : undefined;
  }
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue === undefined)
  {
    return undefined;
  }

  for (const separator of [ ":", "/", "x", "X" ])
  {
    if (normalizedValue.includes(separator) === true)
    {
      const parts = normalizedValue.split(separator);
      if (parts.length === 2)
      {
        const widthPart = Number(parts[0].trim());
        const heightPart = Number(parts[1].trim());
        if (Number.isFinite(widthPart) === true && Number.isFinite(heightPart) === true && widthPart > 0 && heightPart > 0)
        {
          return widthPart / heightPart;
        }
      }
    }
  }

  const numericValue = Number(normalizedValue);
  if (Number.isFinite(numericValue) === true && numericValue > 0)
  {
    return numericValue;
  }
  return undefined;
}

function isHttpUrl(value: string): boolean
{
  return value.startsWith("http://") === true || value.startsWith("https://") === true;
}

function formatKeyLabel(rawKey: string): string
{
  const spacedKey = rawKey
    .replaceAll("_", " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
  if (spacedKey.length === 0)
  {
    return rawKey;
  }
  return spacedKey
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function createRow(label: string, valueElement: UiElement): TableRow
{
  return tableRow([ string(label, FIRST_COLUMN_OPTIONS), valueElement ]);
}

function appendTextRow(rows: TableRow[], label: string, value: unknown, isMultiline: boolean): void
{
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue !== undefined)
  {
    rows.push(createRow(label, string(normalizedValue, isMultiline === true ? MULTILINE_OPTIONS : COPYABLE_OPTIONS)));
  }
}

function appendIdentifierRow(rows: TableRow[], label: string, value: unknown): void
{
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue !== undefined)
  {
    rows.push(createRow(label, identifier(normalizedValue, COPYABLE_OPTIONS)));
  }
}

function appendNumberRow(rows: TableRow[], label: string, value: unknown): void
{
  const parsedNumber = parseFiniteNumber(value);
  if (parsedNumber !== undefined)
  {
    rows.push(createRow(label, numberUnbounded(parsedNumber, COPYABLE_OPTIONS)));
  }
}

function appendNumberWithUnitRow(rows: TableRow[], label: string, value: unknown, unit: string): void
{
  const parsedNumber = parseFiniteNumber(value);
  if (parsedNumber !== undefined)
  {
    rows.push(createRow(label, numberUnbounded(parsedNumber, { ...COPYABLE_OPTIONS, unit })));
  }
}

function appendBooleanBadgeRow(
  rows: TableRow[],
  label: string,
  value: unknown,
  trueLabel: string,
  falseLabel: string,
  trueVariant: BadgeVariant,
  falseVariant: BadgeVariant
): void
{
  if (typeof value === "boolean")
  {
    rows.push(createRow(
      label,
      boolean(value, {
        representation: BooleanRepresentation.badge,
        trueLabel,
        falseLabel,
        variant: value === true ? trueVariant : falseVariant
      })
    ));
  }
}

function appendUrlRow(rows: TableRow[], label: string, value: unknown): void
{
  const normalizedUrl = normalizeNonEmptyString(value);
  if (normalizedUrl !== undefined && isHttpUrl(normalizedUrl) === true)
  {
    rows.push(createRow(label, stringUrl(normalizedUrl, COPYABLE_OPTIONS)));
  }
}

function createDimensionsElement(width: number, height: number): UiElement
{
  return flowing([
    dimensions(width, height, COPYABLE_OPTIONS),
    ratio(width / height)
  ]);
}

function createCollapsibleSection(
  title: string,
  element: UiElement,
  itemCount: number,
  unitSingular: string,
  unitPlural: string
): UiElement
{
  const unit = itemCount === 1 ? unitSingular : unitPlural;
  return collapsibleGroup(title, [ element ], {
    summary: `${itemCount} ${unit}`,
    defaultExpanded: false
  });
}

function formatScalarElement(value: unknown): UiElement | undefined
{
  if (typeof value === "number" && Number.isFinite(value) === true)
  {
    return numberUnbounded(value, COPYABLE_OPTIONS);
  }
  if (typeof value === "boolean")
  {
    return boolean(value, {
      representation: BooleanRepresentation.badge,
      trueLabel: "Yes",
      falseLabel: "No",
      variant: value === true ? BadgeVariant.success : BadgeVariant.neutral
    });
  }
  if (typeof value === "string")
  {
    const normalizedValue = value.trim();
    if (normalizedValue.length === 0)
    {
      return undefined;
    }
    if (isHttpUrl(normalizedValue) === true)
    {
      return stringUrl(normalizedValue, COPYABLE_OPTIONS);
    }
    return string(normalizedValue, COPYABLE_OPTIONS);
  }
  if (isRecord(value) === true || Array.isArray(value) === true)
  {
    return string(JSON.stringify(value), COPYABLE_OPTIONS);
  }
  return undefined;
}

function createRecordsTable(records: Record<string, unknown>[]): UiElement | undefined
{
  // Collects distinct property keys across all records while preserving first-seen order.
  const columnKeys: string[] = [];
  for (const record of records)
  {
    for (const [ entryKey, entryValue ] of Object.entries(record))
    {
      if (
        columnKeys.includes(entryKey) === false &&
        entryValue !== null &&
        entryValue !== undefined &&
        String(entryValue).trim().length > 0
      )
      {
        columnKeys.push(entryKey);
      }
    }
  }

  if (columnKeys.length === 0)
  {
    return undefined;
  }

  const columns = columnKeys.map(columnKey => tableColumn({
    header: formatKeyLabel(columnKey),
    align: TableColumnAlign.left
  }));

  const rows = records.map(record =>
  {
    const cells = columnKeys.map((columnKey, columnIndex) =>
    {
      const cellValue = record[columnKey];
      if (cellValue === null || cellValue === undefined)
      {
        return string("");
      }
      if (columnIndex === 0 && typeof cellValue === "string" && cellValue.trim().length > 0 && isHttpUrl(cellValue.trim()) === false)
      {
        return string(cellValue.trim(), FIRST_COLUMN_OPTIONS);
      }
      return formatScalarElement(cellValue) ?? string("");
    });
    return tableRow(cells);
  });

  return table(rows, {
    withRowSeparators: true,
    columns
  });
}

function collectUniqueTags(tagSources: ReadonlyArray<unknown>): string[]
{
  const uniqueTags = new Set<string>();
  for (const tagSource of tagSources)
  {
    if (Array.isArray(tagSource) === true)
    {
      for (const candidateTag of tagSource)
      {
        const normalizedTag = normalizeNonEmptyString(candidateTag);
        if (normalizedTag !== undefined)
        {
          uniqueTags.add(normalizedTag);
        }
      }
    }
  }
  return Array.from(uniqueTags);
}

function extractImageReferences(rawReferences: unknown): {
  readonly imageUrls: string[];
  readonly fallbackRecords: Record<string, unknown>[];
  readonly fallbackLabels: string[];
}
{
  const imageUrls: string[] = [];
  const fallbackRecords: Record<string, unknown>[] = [];
  const fallbackLabels: string[] = [];

  if (Array.isArray(rawReferences) === false)
  {
    return { imageUrls, fallbackRecords, fallbackLabels };
  }

  for (const entry of rawReferences)
  {
    if (typeof entry === "string")
    {
      const normalizedEntry = entry.trim();
      if (normalizedEntry.length > 0)
      {
        if (isHttpUrl(normalizedEntry) === true)
        {
          imageUrls.push(normalizedEntry);
        }
        else
        {
          fallbackLabels.push(normalizedEntry);
        }
      }
    }
    else if (isRecord(entry) === true)
    {
      let matchedUrl: string | undefined;
      for (const urlKey of REFERENCE_IMAGE_URL_KEYS)
      {
        const candidateUrl = normalizeNonEmptyString(entry[urlKey]);
        if (candidateUrl !== undefined && isHttpUrl(candidateUrl) === true)
        {
          matchedUrl = candidateUrl;
          break;
        }
      }
      if (matchedUrl !== undefined)
      {
        imageUrls.push(matchedUrl);
      }
      else
      {
        fallbackRecords.push(entry);
      }
    }
  }

  return {
    imageUrls: Array.from(new Set<string>(imageUrls)),
    fallbackRecords,
    fallbackLabels: Array.from(new Set<string>(fallbackLabels))
  };
}

function computeEnhancerSection(enhancer: unknown): UiElement | undefined
{
  if (isRecord(enhancer) === false)
  {
    return undefined;
  }

  const typedEnhancer = enhancer as MagnificCreationEnhancer;
  const style = normalizeNonEmptyString(typedEnhancer.style);
  const requestId = normalizeNonEmptyString(typedEnhancer.request_id);
  const isApplied = typedEnhancer.applied === true;
  const isFallback = typedEnhancer.fallback === true;

  // We omit the enhancer section when none of its fields carry active information.
  if (style === undefined && isApplied === false && isFallback === false && requestId === undefined)
  {
    return undefined;
  }

  const enhancerRows: TableRow[] = [];
  appendTextRow(enhancerRows, "Style", style, false);
  appendBooleanBadgeRow(
    enhancerRows,
    "Applied",
    typedEnhancer.applied,
    "Applied",
    "Not Applied",
    BadgeVariant.success,
    BadgeVariant.neutral
  );
  appendBooleanBadgeRow(
    enhancerRows,
    "Fallback",
    typedEnhancer.fallback,
    "Yes",
    "No",
    BadgeVariant.warning,
    BadgeVariant.neutral
  );
  appendIdentifierRow(enhancerRows, "Request ID", requestId);

  if (enhancerRows.length === 0)
  {
    return undefined;
  }

  const summary = style !== undefined
    ? `${style}${isApplied === true ? " (applied)" : ""}`
    : `${enhancerRows.length} ${enhancerRows.length === 1 ? "property" : "properties"}`;

  return collapsibleGroup("Enhancer", [ table(enhancerRows, COMMON_TABLE_OPTIONS) ], {
    summary,
    defaultExpanded: false
  });
}

function computeModifiersSection(rawModifiers: unknown): {
  readonly primaryRow?: TableRow;
  readonly collapsibleSection?: UiElement;
}
{
  if (Array.isArray(rawModifiers) === false || rawModifiers.length === 0)
  {
    return {};
  }

  const stringModifiers: string[] = [];
  const recordModifiers: Record<string, unknown>[] = [];

  for (const modifier of rawModifiers)
  {
    if (typeof modifier === "string" || typeof modifier === "number")
    {
      const normalizedModifier = String(modifier).trim();
      if (normalizedModifier.length > 0)
      {
        stringModifiers.push(normalizedModifier);
      }
    }
    else if (isRecord(modifier) === true)
    {
      recordModifiers.push(modifier);
    }
  }

  if (recordModifiers.length > 0)
  {
    const modifiersTable = createRecordsTable(recordModifiers);
    if (modifiersTable !== undefined)
    {
      return {
        collapsibleSection: createCollapsibleSection(
          "Modifiers",
          modifiersTable,
          recordModifiers.length,
          "modifier",
          "modifiers"
        )
      };
    }
  }

  if (stringModifiers.length > 0)
  {
    return {
      primaryRow: createRow("Modifiers", strings(stringModifiers, { representation: StringRepresentation.chip }))
    };
  }

  return {};
}

function isMagnificFilePayload(instructions: Record<string, unknown>): boolean
{
  return isRecord(instructions["creation"]) === true ||
    "reference" in instructions ||
    "tool_name" in instructions ||
    "download_url" in instructions;
}

function computeMagnificFileRecipeUi(file: MagnificFile): UiContainer
{
  const primaryRows: TableRow[] = [];
  const secondaryRows: TableRow[] = [];
  const creation = isRecord(file.creation) === true ? (file.creation as MagnificCreation) : undefined;
  const metadata = isRecord(creation?.metadata) === true ? (creation.metadata as MagnificCreationMetadata) : undefined;
  const sourceMetadata = isRecord(metadata?.source_metadata) === true ? (metadata.source_metadata as MagnificCreationSourceMetadata) : undefined;
  const model = isRecord(creation?.model) === true ? (creation.model as MagnificModel) : undefined;
  const properties = isRecord(creation?.properties) === true ? (creation.properties as MagnificCreationProperties) : undefined;
  const conversions = isRecord(creation?.conversions) === true ? (creation.conversions as MagnificCreationConversions) : undefined;
  const owner = isRecord(file.owner) === true ? (file.owner as MagnificFileOwner) : undefined;

  // We extract prompts, avoiding duplication when input and source prompts match the final prompt.
  const finalPrompt = normalizeNonEmptyString(metadata?.prompt);
  const inputPrompt = normalizeNonEmptyString(metadata?.inputPrompt);
  const sourcePrompt = normalizeNonEmptyString(sourceMetadata?.prompt);
  const primaryPrompt = finalPrompt ?? inputPrompt ?? sourcePrompt;
  appendTextRow(primaryRows, "Prompt", primaryPrompt, true);
  if (inputPrompt !== undefined && inputPrompt !== primaryPrompt)
  {
    appendTextRow(primaryRows, "Input Prompt", inputPrompt, true);
  }
  if (sourcePrompt !== undefined && sourcePrompt !== primaryPrompt && sourcePrompt !== inputPrompt)
  {
    appendTextRow(primaryRows, "Source Prompt", sourcePrompt, true);
  }

  // We resolve the primary model label and place distinct technical model identifiers in Details.
  const modelName = normalizeNonEmptyString(model?.name);
  const metadataModelName = normalizeNonEmptyString(metadata?.modelName);
  const modelSlug = normalizeNonEmptyString(model?.slug);
  const primaryModel = modelName ?? metadataModelName ?? modelSlug;
  appendIdentifierRow(primaryRows, "Model", primaryModel);
  if (modelSlug !== undefined && modelSlug !== primaryModel)
  {
    appendIdentifierRow(secondaryRows, "Model Slug", modelSlug);
  }
  if (metadataModelName !== undefined && metadataModelName !== primaryModel && metadataModelName !== modelSlug)
  {
    appendIdentifierRow(secondaryRows, "Model Name", metadataModelName);
  }

  // We extract tool, mode, thinking level, and resolution parameters.
  const primaryTool = normalizeNonEmptyString(creation?.tool) ?? normalizeNonEmptyString(file.tool_name);
  appendTextRow(primaryRows, "Tool", primaryTool, false);
  const family = normalizeNonEmptyString(creation?.family);
  if (family !== undefined && family !== primaryTool)
  {
    appendTextRow(secondaryRows, "Family", family, false);
  }

  const primaryMode = normalizeNonEmptyString(metadata?.mode) ?? normalizeNonEmptyString(sourceMetadata?.mode);
  appendTextRow(primaryRows, "Mode", primaryMode, false);
  const requestedMode = normalizeNonEmptyString(metadata?.requestedMode);
  if (requestedMode !== undefined && requestedMode !== primaryMode)
  {
    appendTextRow(secondaryRows, "Requested Mode", requestedMode, false);
  }
  const sourceMode = normalizeNonEmptyString(sourceMetadata?.mode);
  if (sourceMode !== undefined && sourceMode !== primaryMode && sourceMode !== requestedMode)
  {
    appendTextRow(secondaryRows, "Source Mode", sourceMode, false);
  }

  appendTextRow(primaryRows, "Thinking Level", metadata?.thinkingLevel, false);
  appendTextRow(primaryRows, "Resolution", metadata?.resolution, false);

  // We resolve output dimensions first, falling back to input dimensions or aspect ratio.
  const outputWidth = parsePositiveInteger(metadata?.outputWidth);
  const outputHeight = parsePositiveInteger(metadata?.outputHeight);
  const inputWidth = parsePositiveInteger(metadata?.width);
  const inputHeight = parsePositiveInteger(metadata?.height);

  if (outputWidth !== undefined && outputHeight !== undefined)
  {
    primaryRows.push(createRow("Dimensions", createDimensionsElement(outputWidth, outputHeight)));
    if (inputWidth !== undefined && inputHeight !== undefined && (inputWidth !== outputWidth || inputHeight !== outputHeight))
    {
      secondaryRows.push(createRow("Input Dimensions", createDimensionsElement(inputWidth, inputHeight)));
    }
  }
  else if (inputWidth !== undefined && inputHeight !== undefined)
  {
    primaryRows.push(createRow("Dimensions", createDimensionsElement(inputWidth, inputHeight)));
  }
  else
  {
    const parsedRatio = parseAspectRatio(properties?.ratio) ?? parseAspectRatio(metadata?.aspectRatio);
    if (parsedRatio !== undefined)
    {
      primaryRows.push(createRow("Aspect Ratio", ratio(parsedRatio)));
    }
    else
    {
      appendTextRow(primaryRows, "Aspect Ratio", metadata?.aspectRatio, false);
    }
  }

  // We extract seed values while ignoring unset or -1 sentinel values.
  const metadataSeed = normalizeSeed(metadata?.seed);
  const sourceSeed = normalizeSeed(sourceMetadata?.seed);
  const primarySeed = metadataSeed ?? sourceSeed;
  appendIdentifierRow(primaryRows, "Seed", primarySeed);
  if (sourceSeed !== undefined && sourceSeed !== primarySeed)
  {
    appendIdentifierRow(secondaryRows, "Source Seed", sourceSeed);
  }

  appendBooleanBadgeRow(
    primaryRows,
    "Smart Prompt",
    metadata?.smartPrompt,
    "Enabled",
    "Disabled",
    BadgeVariant.success,
    BadgeVariant.neutral
  );

  // We extract image references as thumbnails in the primary table when URLs are available.
  const extractedImageReferences = extractImageReferences(metadata?.imageReferences);
  if (extractedImageReferences.imageUrls.length > 0)
  {
    primaryRows.push(createRow(
      "Reference Images",
      flowing(extractedImageReferences.imageUrls.map(referenceUrl => imageRef(
        referenceUrl,
        REFERENCE_IMAGE_EDGE,
        REFERENCE_IMAGE_EDGE,
        {
          radius: 5,
          openable: true
        }
      )))
    ));
  }
  if (extractedImageReferences.fallbackLabels.length > 0)
  {
    secondaryRows.push(createRow(
      "Reference Images",
      strings(extractedImageReferences.fallbackLabels, { representation: StringRepresentation.chip })
    ));
  }

  const modifiersResult = computeModifiersSection(metadata?.modifiers);
  if (modifiersResult.primaryRow !== undefined)
  {
    primaryRows.push(modifiersResult.primaryRow);
  }

  // We populate secondary details without exposing private user data such as owner email.
  const mergedTags = collectUniqueTags([ metadata?.tags, creation?.user_tags, file.user_tags ]);
  if (mergedTags.length > 0)
  {
    secondaryRows.push(createRow("Tags", strings(mergedTags, { representation: StringRepresentation.chip })));
  }

  appendTextRow(secondaryRows, "Service", metadata?.service, false);
  appendTextRow(secondaryRows, "Status", creation?.status, false);
  appendTextRow(secondaryRows, "Folder", file.folder_name, false);
  appendTextRow(secondaryRows, "Origin", file.origin, false);
  appendTextRow(secondaryRows, "File Name", file.name, false);
  appendTextRow(secondaryRows, "File Type", file.tool_file_type, false);
  appendTextRow(secondaryRows, "Client Type", metadata?.client_type, false);
  appendNumberRow(secondaryRows, "Index", metadata?.index);
  appendNumberRow(secondaryRows, "Elapsed Time", metadata?.elapsedTime);
  appendNumberRow(secondaryRows, "Expected Time", metadata?.expectTime ?? creation?.expectTime);
  appendBooleanBadgeRow(
    secondaryRows,
    "Unlimited",
    metadata?.unlimited,
    "Yes",
    "No",
    BadgeVariant.success,
    BadgeVariant.neutral
  );

  if (creation?.nsfw === true)
  {
    appendBooleanBadgeRow(secondaryRows, "NSFW", true, "NSFW", "Safe", BadgeVariant.danger, BadgeVariant.neutral);
  }
  if (creation?.is_watermarked === true)
  {
    appendBooleanBadgeRow(secondaryRows, "Watermarked", true, "Watermarked", "No", BadgeVariant.warning, BadgeVariant.neutral);
  }
  if (file.shared === true)
  {
    appendBooleanBadgeRow(secondaryRows, "Shared", true, "Shared", "Private", BadgeVariant.neutral, BadgeVariant.neutral);
  }

  const authorName = normalizeNonEmptyString(owner?.display_name) ?? normalizeNonEmptyString(owner?.username);
  appendTextRow(secondaryRows, "Author", authorName, false);

  const createdAtRaw = normalizeNonEmptyString(creation?.created_at) ?? normalizeNonEmptyString(file.created_at);
  if (createdAtRaw !== undefined)
  {
    const createdAtTimestamp = Date.parse(createdAtRaw);
    if (Number.isNaN(createdAtTimestamp) === false)
    {
      secondaryRows.push(createRow("Created At", timestamp(createdAtTimestamp, COPYABLE_OPTIONS)));
    }
  }

  appendUrlRow(secondaryRows, "Web URL", creation?.webUrl);
  appendUrlRow(secondaryRows, "PNG Conversion", conversions?.png);
  appendUrlRow(secondaryRows, "SVG Conversion", conversions?.svg);

  const reference = normalizeNonEmptyString(file.reference);
  const creationIdentifier = normalizeNonEmptyString(creation?.identifier);
  const externalId = normalizeNonEmptyString(file.external_id);
  const metadataSlug = normalizeNonEmptyString(metadata?.slug);

  appendIdentifierRow(secondaryRows, "Reference", reference);
  if (creationIdentifier !== undefined && creationIdentifier !== reference)
  {
    appendIdentifierRow(secondaryRows, "Creation ID", creationIdentifier);
  }
  if (externalId !== undefined && externalId !== reference && externalId !== creationIdentifier)
  {
    appendIdentifierRow(secondaryRows, "External ID", externalId);
  }
  if (metadataSlug !== undefined && metadataSlug !== modelSlug && metadataSlug !== primaryModel)
  {
    appendIdentifierRow(secondaryRows, "Slug", metadataSlug);
  }
  appendIdentifierRow(secondaryRows, "Task ID", metadata?.task_id);
  appendIdentifierRow(secondaryRows, "Request ID", metadata?.request_id);
  appendIdentifierRow(secondaryRows, "IQS Task ID", metadata?.iqsTaskId);
  appendIdentifierRow(secondaryRows, "Transaction ID", metadata?.transactionId);

  const elements: UiElement[] = [];
  if (primaryRows.length > 0)
  {
    elements.push(table(primaryRows, COMMON_TABLE_OPTIONS));
  }

  const enhancerSection = computeEnhancerSection(metadata?.enhancer);
  if (enhancerSection !== undefined)
  {
    elements.push(enhancerSection);
  }

  if (modifiersResult.collapsibleSection !== undefined)
  {
    elements.push(modifiersResult.collapsibleSection);
  }

  if (extractedImageReferences.fallbackRecords.length > 0)
  {
    const imageReferencesTable = createRecordsTable(extractedImageReferences.fallbackRecords);
    if (imageReferencesTable !== undefined)
    {
      elements.push(createCollapsibleSection(
        "Reference Images",
        imageReferencesTable,
        extractedImageReferences.fallbackRecords.length,
        "reference",
        "references"
      ));
    }
  }

  if (secondaryRows.length > 0)
  {
    elements.push(createCollapsibleSection(
      "Details",
      table(secondaryRows, COMMON_TABLE_OPTIONS),
      secondaryRows.length,
      "property",
      "properties"
    ));
  }

  return createUiContainer({ elements });
}

function computeDirectParametersRecipeUi(instructions: Record<string, unknown>): UiContainer
{
  const primaryRows: TableRow[] = [];
  const secondaryRows: TableRow[] = [];
  const handledKeys = new Set<string>();

  for (const definition of DIRECT_PARAMETER_DEFINITIONS)
  {
    handledKeys.add(definition.key);
    const propertyValue = instructions[definition.key];
    if (propertyValue === undefined || propertyValue === null)
    {
      continue;
    }

    if (definition.kind === "multiline")
    {
      appendTextRow(primaryRows, definition.label, propertyValue, true);
    }
    else if (definition.kind === "identifier")
    {
      appendIdentifierRow(primaryRows, definition.label, propertyValue);
    }
    else if (definition.kind === "string")
    {
      appendTextRow(primaryRows, definition.label, propertyValue, false);
    }
    else if (definition.kind === "number")
    {
      appendNumberRow(primaryRows, definition.label, propertyValue);
    }
    else if (definition.kind === "pixels")
    {
      appendNumberWithUnitRow(primaryRows, definition.label, propertyValue, "px");
    }
  }

  for (const [ propertyKey, propertyValue ] of Object.entries(instructions))
  {
    if (handledKeys.has(propertyKey) === false && propertyValue !== undefined && propertyValue !== null)
    {
      const formattedElement = formatScalarElement(propertyValue);
      if (formattedElement !== undefined)
      {
        secondaryRows.push(createRow(formatKeyLabel(propertyKey), formattedElement));
      }
    }
  }

  const elements: UiElement[] = [];
  if (primaryRows.length > 0)
  {
    elements.push(table(primaryRows, COMMON_TABLE_OPTIONS));
  }
  if (secondaryRows.length > 0)
  {
    elements.push(createCollapsibleSection(
      "Details",
      table(secondaryRows, COMMON_TABLE_OPTIONS),
      secondaryRows.length,
      "property",
      "properties"
    ));
  }

  return createUiContainer({ elements });
}

export function computeMagnificRecipeUi(instructions: Record<string, unknown>): UiContainer
{
  if (isRecord(instructions) === false)
  {
    return createUiContainer({ elements: [] });
  }

  if (isMagnificFilePayload(instructions) === true)
  {
    return computeMagnificFileRecipeUi(instructions as MagnificFile);
  }

  return computeDirectParametersRecipeUi(instructions);
}
