import {
  collapsibleGroup,
  createUiContainer,
  dimensions,
  flowing,
  GenerationParameterRole,
  ratio,
  Separator,
  string,
  StringRepresentation,
  strings,
  stringUrl,
  surface,
  SurfaceVariant,
  table,
  tableColumn,
  TableColumnAlign,
  tableRow,
  type TableRow,
  TextIntensity,
  type UiContainer,
  type UiElement
} from "@picteus/extension-sdk";
import { MagnificCreation, MagnificCreationImageReference } from "./magnificDefinitions";


interface ResolvedImageReference
{

  readonly id: string;
  readonly url: string;

}

const CREATION_IMAGE_PREFIX = "creation:";

const MAGNIFIC_CREATION_URL_PREFIX = "https://www.magnific.com/app/creation/";

const FIRST_COLUMN_OPTIONS =
  {
    modifiers: { intensity: TextIntensity.low }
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
    isStriped: true,
    columns:
      [
        tableColumn(),
        tableColumn({ align: TableColumnAlign.right })
      ]
  };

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

function parsePositiveInteger(value: unknown): number | undefined
{
  let parsedNumber: number | undefined;
  if (typeof value === "number")
  {
    parsedNumber = Number.isFinite(value) === true ? value : undefined;
  }
  else if (typeof value === "string")
  {
    const trimmedValue = value.trim();
    if (trimmedValue.length > 0)
    {
      const candidateNumber = Number(trimmedValue);
      parsedNumber = Number.isFinite(candidateNumber) === true ? candidateNumber : undefined;
    }
  }
  if (parsedNumber === undefined || parsedNumber <= 0 || Number.isInteger(parsedNumber) === false)
  {
    return undefined;
  }
  return parsedNumber;
}

function createRow(label: string, valueElement: UiElement): TableRow
{
  return tableRow([ string(label, FIRST_COLUMN_OPTIONS), valueElement ]);
}

function appendTextRow(rows: TableRow[], label: string, value: unknown): void
{
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue !== undefined)
  {
    rows.push(createRow(label, string(normalizedValue, COPYABLE_OPTIONS)));
  }
}

function appendMultilineTextRow(rows: TableRow[], label: string, value: unknown): void
{
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue !== undefined)
  {
    rows.push(createRow(label, string(normalizedValue, MULTILINE_OPTIONS)));
  }
}

function appendIdentifierRow(rows: TableRow[], label: string, value: unknown): void
{
  const normalizedValue = normalizeNonEmptyString(value);
  if (normalizedValue !== undefined)
  {
    rows.push(createRow(label, string(normalizedValue, { representation: StringRepresentation.token, modifiers: { ...COPYABLE_OPTIONS.modifiers, monospace: true } })));
  }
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

function extractImageReferences(rawReferences: ReadonlyArray<unknown> | undefined): ResolvedImageReference[]
{
  if (Array.isArray(rawReferences) === false)
  {
    return [];
  }

  // We extract Magnific creation URLs from image references matching type "reference" and category "image".
  const seenIds = new Set<string>();
  const resolvedReferences: ResolvedImageReference[] = [];
  for (const candidateReference of rawReferences)
  {
    if (typeof candidateReference !== "object" || candidateReference === null)
    {
      continue;
    }
    const imageReference = candidateReference as Partial<MagnificCreationImageReference>;
    if (imageReference.type !== "reference" || imageReference.category !== "image")
    {
      continue;
    }
    const rawImage = normalizeNonEmptyString(imageReference.image);
    if (rawImage === undefined || rawImage.startsWith(CREATION_IMAGE_PREFIX) === false)
    {
      continue;
    }
    const creationId = rawImage.substring(CREATION_IMAGE_PREFIX.length).trim();
    if (creationId.length > 0 && seenIds.has(creationId) === false)
    {
      seenIds.add(creationId);
      resolvedReferences.push({
        id: creationId,
        url: `${MAGNIFIC_CREATION_URL_PREFIX}${creationId}`
      });
    }
  }

  return resolvedReferences;
}

export function computeMagnificRecipeUi(instructions: Record<string, unknown>): UiContainer
{
  if (!(typeof instructions === "object" && instructions !== null))
  {
    return createUiContainer({ elements: [] });
  }

  const creation = instructions as Partial<MagnificCreation>;
  const metadata = creation.metadata;
  const sourceMetadata = metadata?.source_metadata;

  const elements: UiElement[] = [];
  const primaryRows: TableRow[] = [];
  const secondaryRows: TableRow[] = [];

  // We populate the Prompt surface and the primary Parameters section.
  const prompt = normalizeNonEmptyString(metadata?.prompt);
  if (prompt !== undefined)
  {
    elements.push(
      surface(
        [ string(prompt, { ...MULTILINE_OPTIONS, role: GenerationParameterRole.Prompt }) ],
        { title: "Prompt", variant: SurfaceVariant.plain }
      )
    );
  }

  const inputPrompt = normalizeNonEmptyString(metadata?.inputPrompt);
  if (inputPrompt !== undefined && inputPrompt !== prompt)
  {
    appendMultilineTextRow(primaryRows, "Input Prompt", inputPrompt);
  }

  const resolution = normalizeNonEmptyString(metadata?.resolution);
  if (resolution !== undefined)
  {
    primaryRows.push(createRow("Resolution", string(resolution, { ...COPYABLE_OPTIONS, role: GenerationParameterRole.Resolution })));
  }

  const mergedTags = collectUniqueTags([ metadata?.tags, creation?.user_tags ]);
  if (mergedTags.length > 0)
  {
    primaryRows.push(createRow("Tags", strings(mergedTags, { representation: StringRepresentation.badge })));
  }

  const imageReferences = extractImageReferences(metadata?.imageReferences);
  if (imageReferences.length > 0)
  {
    primaryRows.push(createRow(
      "Image References",
      flowing(
        imageReferences.map(reference => stringUrl(reference.url, { label: reference.id, ...COPYABLE_OPTIONS })),
        { separator: Separator.dot }
      )
    ));
  }

  // We populate the Details section with Dimensions, Seed, distinct File Name, Tool, Creation ID, and External ID.
  const outputWidth = parsePositiveInteger(metadata?.outputWidth);
  const outputHeight = parsePositiveInteger(metadata?.outputHeight);
  const inputWidth = parsePositiveInteger(metadata?.width);
  const inputHeight = parsePositiveInteger(metadata?.height);
  const resolvedWidth = outputWidth !== undefined && outputHeight !== undefined ? outputWidth : inputWidth;
  const resolvedHeight = outputWidth !== undefined && outputHeight !== undefined ? outputHeight : inputHeight;
  if (resolvedWidth !== undefined && resolvedHeight !== undefined)
  {
    secondaryRows.push(createRow(
      "Dimensions",
      flowing([
        dimensions(resolvedWidth, resolvedHeight, { ...COPYABLE_OPTIONS, role: GenerationParameterRole.Dimensions }),
        ratio(resolvedWidth / resolvedHeight, { role: GenerationParameterRole.AspectRatio })
      ])
    ));
  }

  const seed = normalizeSeed(metadata?.seed) ?? normalizeSeed(sourceMetadata?.seed);
  if (seed !== undefined)
  {
    secondaryRows.push(createRow("Seed", string(seed, { ...COPYABLE_OPTIONS, role: GenerationParameterRole.Seed })));
  }

  const fileName = normalizeNonEmptyString(metadata?.name);
  if (fileName !== undefined && fileName !== prompt)
  {
    appendTextRow(secondaryRows, "File Name", fileName);
  }

  appendTextRow(secondaryRows, "Tool", creation.tool);
  appendIdentifierRow(secondaryRows, "Creation ID", creation.identifier);
  appendIdentifierRow(secondaryRows, "ID", typeof creation.id === "number" ? creation.id.toString(10) : undefined);

  if (primaryRows.length > 0)
  {
    elements.push(
      surface(
        [ table(primaryRows, COMMON_TABLE_OPTIONS) ],
        { title: "Parameters", variant: SurfaceVariant.outlined }
      )
    );
  }
  if (secondaryRows.length > 0)
  {
    const unit = secondaryRows.length === 1 ? "property" : "properties";
    elements.push(collapsibleGroup("Details", [ table(secondaryRows, COMMON_TABLE_OPTIONS) ], {
      summary: `${secondaryRows.length} ${unit}`,
      defaultExpanded: false
    }));
  }

  return createUiContainer({ elements });
}
