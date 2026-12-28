import React from "react";
import i18n, { TFunction } from "i18next";

import {
  boolean,
  code,
  CodeLanguage,
  collapsibleGroup,
  createUiContainer,
  flowing,
  html,
  markdown,
  numberUnbounded,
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
  TableColumnWidthMode,
  tableRow,
  TableRow,
  TextIntensity,
  timestamp,
  TruncateMode,
  TruncatePosition,
  UiContainer,
  UiElement
} from "@picteus/shared-core";
import {
  ExtensionImageEmbeddings,
  ExtensionImageFeature,
  GenerationRecipe,
  GenerationRecipeFromJSON,
  Image,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageMetadata as PicteusImageMetadata
} from "@picteus/ws-client";

import { freeForm } from "generated/ViewKit.tsx";

import { ImageOrSummary, ViewMode } from "types";
import { capitalizeText } from "utils";

import { Common, ImageItemsGallery, ImageItemWrapper } from "app/components";


const sortedFeatureTypes: readonly ImageFeatureType[] =
  [
    ImageFeatureType.Description,
    ImageFeatureType.Caption,
    ImageFeatureType.Comment,
    ImageFeatureType.Physics,
    ImageFeatureType.Annotation,
    ImageFeatureType.Identity,
    ImageFeatureType.Metadata,
    ImageFeatureType.Other
  ] as const;

export const builtInSectionIds =
  {
    information: "information",
    tags: "tags",
    recipe: "recipe",
    rawFeatures: "rawFeatures",
    metadata: "metadata",
    embeddings: "embeddings"
  } as const;

export const defaultOrderSectionIds: readonly string[] =
  [
    builtInSectionIds.recipe,
    builtInSectionIds.tags,
    builtInSectionIds.information,
    builtInSectionIds.embeddings,
    ...sortedFeatureTypes.map((type) => `feature:${type}`),
    builtInSectionIds.rawFeatures,
    builtInSectionIds.metadata
  ] as const;

export type ImageDataSectionDescriptorType =
  {
    readonly id: string;
    readonly label: string;
    readonly badge?: string | number;
  };

export const METADATA_SOURCES_KEYS: readonly (keyof PicteusImageMetadata)[] =
  [
    "all",
    "exif",
    "iptc",
    "xmp",
    "icc",
    "tiffTagPhotoshop",
    "others"
  ] as const;

export const tableLabelOptions = { modifiers: { intensity: TextIntensity.low } };
export const copyableSingleLineUrlModifiers = {
  copyable: true,
  truncate: {
    limit: 1,
    mode: TruncateMode.lines,
    showMore: false
  }
};
const copyableOptions = { modifiers: { copyable: true } };
const copyableJsonOptions = { ...copyableOptions, language: CodeLanguage.json };
const copyableXmlOptions = { ...copyableOptions, language: CodeLanguage.xml };
const copyableYamlOptions = { ...copyableOptions, language: CodeLanguage.yaml };
const RECIPE_ID_TRUNCATE_LIMIT = 14;
const RECIPE_COMMON_LABEL_COLUMN_WIDTH_PERCENT = 32;

export function isMetadataValuePresent(value: string | undefined): boolean
{
  return value !== undefined && value !== "{}" && value.trim().length > 0;
}

export function getPresentMetadataKeys(metadata: PicteusImageMetadata | undefined | null): (keyof PicteusImageMetadata)[]
{
  if (metadata === undefined || metadata === null)
  {
    return [];
  }

  return METADATA_SOURCES_KEYS.filter((metadataKey) =>
  {
    const rawValue = metadata[metadataKey];
    return isMetadataValuePresent(rawValue);
  });
}

export function featureTypeComparison(type1: ImageFeatureType, type2: ImageFeatureType): number
{
  const index1 = sortedFeatureTypes.indexOf(type1);
  const index2 = sortedFeatureTypes.indexOf(type2);
  if (index1 !== -1 && index2 !== -1)
  {
    return index1 - index2;
  }
  if (index1 !== -1)
  {
    return -1;
  }
  if (index2 !== -1)
  {
    return 1;
  }
  return type1.localeCompare(type2);
}

function attempt<T>(operation: () => T): T | undefined
{
  try
  {
    return operation();
  }
  catch (_error)
  {
    return undefined;
  }
}

// JSON.parse never returns undefined on success, so an undefined result unambiguously denotes a parsing failure
function tryParseJson(value: string): unknown
{
  return attempt(() => JSON.parse(value));
}

export function createSchemaComplianceUiContainer(t: TFunction = i18n.t): UiContainer
{
  return createUiContainer({
    elements: [
      string(t("imageDetail.schemaComplianceError"), {
        modifiers: {
          intensity: TextIntensity.low
        }
      })
    ]
  });
}

export function parseFeatureUiContainer(feature: ExtensionImageFeature, t: TFunction = i18n.t): UiContainer
{
  return attempt(() => UiContainer.parse(feature.value)) ?? createSchemaComplianceUiContainer(t);
}

export function inferNonUiElement(imageFeature: ExtensionImageFeature): UiElement
{
  const value = imageFeature.value;
  if (imageFeature.type === ImageFeatureType.Caption)
  {
    return string(String(value), { ...copyableOptions, representation: StringRepresentation.multiline });
  }

  let element: UiElement;
  switch (imageFeature.format)
  {
    case ImageFeatureFormat.Json:
    {
      const jsonContent = typeof value === "string" ? value : JSON.stringify(value, undefined, 2);
      element = code(jsonContent, copyableJsonOptions);
      break;
    }
    case ImageFeatureFormat.Yaml:
      element = code(String(value), copyableYamlOptions);
      break;
    case ImageFeatureFormat.Markdown:
      element = markdown(String(value), copyableOptions);
      break;
    case ImageFeatureFormat.Xml:
      element = code(String(value), copyableXmlOptions);
      break;
    case ImageFeatureFormat.Html:
      element = html(String(value));
      break;
    case ImageFeatureFormat.Binary:
      element = string("<binary>", { modifiers: { monospace: true } });
      break;
    case ImageFeatureFormat.String:
      element = string(String(value), { ...copyableOptions, representation: StringRepresentation.multiline });
      break;
    case ImageFeatureFormat.Integer:
    {
      const parsedInteger = typeof value === "number" ? value : parseInt(String(value), 10);
      element = numberUnbounded(Number.isNaN(parsedInteger) ? 0 : parsedInteger);
      break;
    }
    case ImageFeatureFormat.Float:
    {
      const parsedFloat = typeof value === "number" ? value : parseFloat(String(value));
      element = numberUnbounded(Number.isNaN(parsedFloat) ? 0 : parsedFloat);
      break;
    }
    case ImageFeatureFormat.Boolean:
    {
      const parsedBoolean = typeof value === "boolean" ? value : String(value) === "true";
      element = boolean(parsedBoolean);
      break;
    }
    default:
      element = string(String(value));
      break;
  }

  return element;
}

export function isDisplayedInRecipeCard(feature: ExtensionImageFeature): boolean
{
  return feature.type === ImageFeatureType.Recipe;
}

export function isDisplayedInFeatureTypeCards(feature: ExtensionImageFeature): boolean
{
  if (feature.type === ImageFeatureType.Recipe || feature.type === ImageFeatureType.Metadata)
  {
    return false;
  }
  if (feature.type === ImageFeatureType.Caption)
  {
    return true;
  }
  if (feature.format === ImageFeatureFormat.Ui || feature.format === ImageFeatureFormat.Html || feature.format === ImageFeatureFormat.Markdown)
  {
    return true;
  }
  if (feature.format === ImageFeatureFormat.String)
  {
    return (
      feature.type === ImageFeatureType.Description ||
      feature.type === ImageFeatureType.Comment ||
      feature.type === ImageFeatureType.Identity
    );
  }
  return false;
}

export function extractRecipe(feature: ExtensionImageFeature): GenerationRecipe | undefined
{
  const parsed = typeof feature.value === "string" ? tryParseJson(feature.value) : feature.value;
  if (parsed === undefined)
  {
    return undefined;
  }

  return attempt(() => GenerationRecipeFromJSON(parsed));
}

function formatDisplayUrl(url: string): string
{
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

function computeRecipeCommonSurface(
  generationRecipe: GenerationRecipe,
  t: TFunction = i18n.t,
  viewMode: ViewMode = "gallery"
): UiElement | undefined
{
  const rows: TableRow[] = [];

  if (generationRecipe.modelTags && generationRecipe.modelTags.length > 0)
  {
    const labelKey = generationRecipe.modelTags.length > 1 ? "field.modelTags" : "field.model";
    const valueElement = generationRecipe.modelTags.length === 1
      ? string(generationRecipe.modelTags[0], { modifiers: { monospace: true, copyable: true } })
      : strings(generationRecipe.modelTags, { separator: Separator.comma, modifiers: { monospace: true, copyable: true } });
    rows.push(tableRow([ string(t(labelKey), tableLabelOptions), valueElement ]));
  }

  if (generationRecipe.aspectRatio !== undefined)
  {
    rows.push(tableRow([
      string(t("field.aspectRatio"), tableLabelOptions),
      ratio(generationRecipe.aspectRatio, { modifiers: { copyable: true } })
    ]));
  }

  if (generationRecipe.author)
  {
    rows.push(tableRow([
      string(t("field.author"), tableLabelOptions),
      string(generationRecipe.author)
    ]));
  }

  if (generationRecipe.inceptionDate !== undefined)
  {
    rows.push(tableRow([
      string(t("field.created"), tableLabelOptions),
      timestamp(generationRecipe.inceptionDate)
    ]));
  }

  if (generationRecipe.software)
  {
    rows.push(tableRow([
      string(t("field.software"), tableLabelOptions),
      string(generationRecipe.software)
    ]));
  }

  if (generationRecipe.id)
  {
    rows.push(tableRow([
      string(t("field.id"), tableLabelOptions),
      string(generationRecipe.id, {
        modifiers: {
          monospace: true,
          copyable: true,
          truncate: {
            limit: RECIPE_ID_TRUNCATE_LIMIT,
            mode: TruncateMode.characters,
            position: TruncatePosition.middle,
            showMore: false
          }
        }
      })
    ]));
  }

  if (generationRecipe.url)
  {
    rows.push(tableRow([
      string(t("field.link"), tableLabelOptions),
      stringUrl(generationRecipe.url, {
        label: formatDisplayUrl(generationRecipe.url),
        modifiers: copyableSingleLineUrlModifiers
      })
    ]));
  }

  if (generationRecipe.inputAssets && generationRecipe.inputAssets.length > 0)
  {
    rows.push(tableRow([
      string(t("field.assetIds"), tableLabelOptions),
      flowing(
        generationRecipe.inputAssets.map((asset, index) => freeForm(
          React.createElement(ImageItemWrapper, {
            key: `${asset}-${index}`,
            idOrImage: asset,
            viewMode,
            edge: Common.ImageThumbnailSmallEdge
          })
        ))
      )
    ]));
  }

  if (rows.length === 0)
  {
    return undefined;
  }

  return surface(
    [
      table(rows, {
        columns: [
          tableColumn({ align: TableColumnAlign.left, width: RECIPE_COMMON_LABEL_COLUMN_WIDTH_PERCENT, widthMode: TableColumnWidthMode.fixed }),
          tableColumn({ align: TableColumnAlign.left })
        ]
      })
    ],
    { variant: SurfaceVariant.subtle }
  );
}

function createRecipePromptSurface(promptText: string, t: TFunction): UiElement
{
  return surface(
    [ string(promptText, { representation: StringRepresentation.multiline, modifiers: { copyable: true } }) ],
    { title: t("field.prompt"), variant: SurfaceVariant.plain }
  );
}

export function convertRecipeToContainer(
  generationRecipe: GenerationRecipe | undefined,
  t: TFunction = i18n.t,
  viewMode: ViewMode = "gallery"
): UiContainer
{
  if (generationRecipe === undefined)
  {
    return createSchemaComplianceUiContainer(t);
  }

  const elements: UiElement[] = [];
  const commonSurface = computeRecipeCommonSurface(generationRecipe, t, viewMode);
  if (commonSurface !== undefined)
  {
    elements.push(commonSurface);
  }

  if (generationRecipe.prompt && typeof generationRecipe.prompt === "object")
  {
    const prompt = generationRecipe.prompt;
    if (prompt.kind === "textual" && prompt.text.length > 0)
    {
      elements.push(createRecipePromptSurface(prompt.text, t));
    }
    else if (prompt.kind === "instructions")
    {
      elements.push(surface(
        [
          collapsibleGroup(
            t("field.details"),
            [ code(JSON.stringify(prompt.value, undefined, 2), copyableJsonOptions) ]
          )
        ],
        { title: t("field.properties"), variant: SurfaceVariant.plain }
      ));
    }
  }

  return createUiContainer({ elements });
}

export function augmentRecipeUiContainer(
  feature: ExtensionImageFeature,
  container: UiContainer,
  recipeFeatures: readonly ExtensionImageFeature[],
  t: TFunction = i18n.t,
  viewMode: ViewMode = "gallery"
): UiContainer
{
  const vectorialFeature = recipeFeatures.find((candidateFeature) => candidateFeature.id === feature.id && candidateFeature.format === ImageFeatureFormat.Json);
  if (vectorialFeature !== undefined)
  {
    const generationRecipe = extractRecipe(vectorialFeature);
    if (generationRecipe !== undefined)
    {
      const prefixElements: UiElement[] = [];
      const commonSurface = computeRecipeCommonSurface(generationRecipe, t, viewMode);
      if (commonSurface !== undefined)
      {
        prefixElements.push(commonSurface);
      }

      if (generationRecipe.prompt && typeof generationRecipe.prompt === "object")
      {
        const prompt = generationRecipe.prompt;
        if (prompt.kind === "textual" && prompt.text.length > 0)
        {
          prefixElements.push(createRecipePromptSurface(prompt.text, t));
        }
        else if (
          prompt.kind === "instructions"
          && container.elements.length > 0
          && container.elements.some(element => element.type === "surface" && element.title !== undefined) === false
        )
        {
          const wrappedProperties = surface(container.elements, {
            title: t("field.properties"),
            variant: SurfaceVariant.plain
          });
          container.elements.splice(0, container.elements.length, ...prefixElements, wrappedProperties);
          return container;
        }
      }

      if (prefixElements.length > 0)
      {
        container.elements.splice(0, 0, ...prefixElements);
      }
    }
  }
  return container;
}

export type ImageFeatureContainerType =
  {
    readonly extensionId: string;
    readonly type: ImageFeatureType;
    readonly name?: string;
    readonly uiContainer: UiContainer;
  };

export function computeRecipeFeatureContainers(
  recipeFeatures: readonly ExtensionImageFeature[],
  t: TFunction = i18n.t,
  viewMode: ViewMode = "gallery"
): ImageFeatureContainerType[]
{
  // We group recipe features by extension identifier
  const featuresByExtensionMap = new Map<string, ExtensionImageFeature[]>();
  for (const feature of recipeFeatures)
  {
    let extensionFeatures = featuresByExtensionMap.get(feature.id);
    if (extensionFeatures === undefined)
    {
      extensionFeatures = [];
      featuresByExtensionMap.set(feature.id, extensionFeatures);
    }
    extensionFeatures.push(feature);
  }

  const featureContainers: ImageFeatureContainerType[] = [];
  for (const extensionFeatures of featuresByExtensionMap.values())
  {
    const uiFeatures = extensionFeatures.filter((feature) => feature.format === ImageFeatureFormat.Ui);
    if (uiFeatures.length > 0)
    {
      for (const feature of uiFeatures)
      {
        const container = augmentRecipeUiContainer(feature, parseFeatureUiContainer(feature, t), recipeFeatures, t, viewMode);
        featureContainers.push({
          extensionId: feature.id,
          type: feature.type,
          name: feature.name,
          uiContainer: container
        });
      }
    }
    else
    {
      for (const feature of extensionFeatures)
      {
        const container = feature.format === ImageFeatureFormat.Json
          ? convertRecipeToContainer(extractRecipe(feature), t, viewMode)
          : UiContainer.builder().add(inferNonUiElement(feature)).build();
        featureContainers.push({
          extensionId: feature.id,
          type: feature.type,
          name: feature.name,
          uiContainer: container
        });
      }
    }
  }

  return featureContainers;
}

export function getAvailableFeatureTypes(features: readonly ExtensionImageFeature[]): ImageFeatureType[]
{
  const distinctTypesSet = new Set<ImageFeatureType>();
  for (const feature of features)
  {
    if (isDisplayedInFeatureTypeCards(feature))
    {
      distinctTypesSet.add(feature.type);
    }
  }
  return Array.from(distinctTypesSet).sort(featureTypeComparison);
}

export function computeTypeFeatureContainers(
  type: ImageFeatureType,
  features: readonly ExtensionImageFeature[],
  t: TFunction = i18n.t
): ImageFeatureContainerType[]
{
  const featuresForType = features.filter((feature) => feature.type === type && isDisplayedInFeatureTypeCards(feature));
  const extensionIds = Array.from(new Set(featuresForType.map((feature) => feature.id)));

  const featureContainers: ImageFeatureContainerType[] = [];
  for (const extensionId of extensionIds)
  {
    const extensionUiFeatures = featuresForType.filter((feature) => feature.id === extensionId && isDisplayedInFeatureTypeCards(feature));

    for (const uiFeature of extensionUiFeatures)
    {
      featureContainers.push({
        extensionId,
        type,
        name: uiFeature.name,
        uiContainer: uiFeature.format === ImageFeatureFormat.Ui && uiFeature.type !== ImageFeatureType.Caption
          ? parseFeatureUiContainer(uiFeature, t)
          : UiContainer.builder().add(inferNonUiElement(uiFeature)).build()
      });
    }
  }

  return featureContainers;
}

export function computeRawFeatureContainers(
  rawFeatures: readonly ExtensionImageFeature[]
): ImageFeatureContainerType[]
{
  return rawFeatures.map((rawFeature) =>
  {
    const featureName = rawFeature.name !== undefined
      ? `${capitalizeText(rawFeature.type)} (${rawFeature.name})`
      : capitalizeText(rawFeature.type);

    return {
      extensionId: rawFeature.id,
      type: rawFeature.type,
      name: featureName,
      uiContainer: rawFeature.format === ImageFeatureFormat.Ui && rawFeature.type !== ImageFeatureType.Caption
        ? parseFeatureUiContainer(rawFeature)
        : UiContainer.builder().add(inferNonUiElement(rawFeature)).build()
    };
  });
}

export function inferMetadataUiContainer(value: string): UiContainer
{
  function convertValueToUiElement(propertyValue: unknown): UiElement
  {
    if (propertyValue === null || propertyValue === undefined)
    {
      return string("-", copyableOptions);
    }

    if (typeof propertyValue === "boolean")
    {
      return boolean(propertyValue);
    }

    if (typeof propertyValue === "number")
    {
      return numberUnbounded(propertyValue, copyableOptions);
    }

    if (typeof propertyValue === "string")
    {
      const trimmedValue = propertyValue.trim();
      if (trimmedValue.startsWith("<") && trimmedValue.endsWith(">"))
      {
        return code(propertyValue, copyableXmlOptions);
      }

      if ((trimmedValue.startsWith("{") && trimmedValue.endsWith("}")) || (trimmedValue.startsWith("[") && trimmedValue.endsWith("]")))
      {
        const parsedNested = tryParseJson(trimmedValue);
        if (parsedNested !== undefined)
        {
          return code(JSON.stringify(parsedNested, undefined, 2), copyableJsonOptions);
        }
        // We treat unparseable JSON strings as standard text
      }

      if (trimmedValue.startsWith("http://") || trimmedValue.startsWith("https://"))
      {
        return stringUrl(trimmedValue, copyableOptions);
      }

      return string(propertyValue, { ...copyableOptions, representation: StringRepresentation.multiline });
    }

    if (typeof propertyValue === "object")
    {
      return code(JSON.stringify(propertyValue, undefined, 2), copyableJsonOptions);
    }

    return string(String(propertyValue), copyableOptions);
  }

  let element: UiElement;

  const parsed = tryParseJson(value);
  if (parsed !== undefined)
  {
    if (typeof parsed === "object" && parsed !== null && Array.isArray(parsed) === false)
    {
      const entries = Object.entries(parsed as Record<string, unknown>);
      if (entries.length > 0)
      {
        const rows: TableRow[] = entries.map(([ propertyKey, propertyValue ]) =>
          tableRow([
            string(propertyKey, tableLabelOptions),
            convertValueToUiElement(propertyValue)
          ])
        );

        element = table(rows, {
          columns: [
            tableColumn({ align: TableColumnAlign.left, width: 25, widthMode: TableColumnWidthMode.maximum }),
            tableColumn({ align: TableColumnAlign.left })
          ]
        });
      }
      else
      {
        element = code("{}", copyableJsonOptions);
      }
    }
    else if (Array.isArray(parsed))
    {
      element = code(JSON.stringify(parsed, undefined, 2), copyableJsonOptions);
    }
    else
    {
      element = convertValueToUiElement(parsed);
    }
  }
  else
  {
    const trimmedValue = value.trim();
    if (trimmedValue.startsWith("<") && trimmedValue.endsWith(">"))
    {
      element = code(value, copyableXmlOptions);
    }
    else
    {
      element = string(value, { ...copyableOptions, representation: StringRepresentation.multiline });
    }
  }

  return createUiContainer({
    elements: [ element ]
  });
}

export function computeEmbeddingModelUiContainer(
  closestImages: readonly (string | ImageOrSummary)[],
  viewMode: ViewMode
): UiContainer
{
  const elements: UiElement[] = [];

  if (closestImages.length > 0)
  {
    elements.push(
      freeForm(
        React.createElement(ImageItemsGallery, {
          idsOrImages: closestImages,
          viewMode
        })
      )
    );
  }

  return createUiContainer({ elements });
}

export function computeAvailableSectionDescriptors(
  image: Image,
  t: TFunction = i18n.t,
  embeddings?: readonly ExtensionImageEmbeddings[]
): ImageDataSectionDescriptorType[]
{
  const sections: ImageDataSectionDescriptorType[] = [
    {
      id: builtInSectionIds.information,
      label: t("imageDetail.information")
    }
  ];

  if (image.tags && image.tags.length > 0)
  {
    sections.push({
      id: builtInSectionIds.tags,
      label: t("imageDetail.tags"),
      badge: image.tags.length
    });
  }

  const recipeFeatures = image.features.filter((feature) => feature.type === ImageFeatureType.Recipe);
  const recipeFeatureContainers = computeRecipeFeatureContainers(recipeFeatures, t);
  if (recipeFeatureContainers.length > 0)
  {
    sections.push({
      id: builtInSectionIds.recipe,
      label: t("imageDetail.recipe")
    });
  }

  const totalEmbeddingsCount = embeddings?.reduce(
    (accumulated, extensionEmbeddings) => accumulated + extensionEmbeddings.embeddings.length,
    0
  ) ?? 0;
  if (totalEmbeddingsCount > 0)
  {
    sections.push({
      id: builtInSectionIds.embeddings,
      label: t("imageDetail.embeddings"),
      badge: totalEmbeddingsCount
    });
  }

  const availableFeatureTypes = getAvailableFeatureTypes(image.features);
  for (const featureType of availableFeatureTypes)
  {
    const sectionId = `feature:${featureType}`;
    const featuresForTypeCount = image.features.filter(
      (feature) => feature.type === featureType && isDisplayedInFeatureTypeCards(feature)
    ).length;

    sections.push({
      id: sectionId,
      label: t(`imageDetail.type.${featureType}`),
      badge: featuresForTypeCount
    });
  }

  const rawFeatures = image.features.filter(
    (feature) => !isDisplayedInRecipeCard(feature) && !isDisplayedInFeatureTypeCards(feature)
  );
  if (rawFeatures.length > 0)
  {
    sections.push({
      id: builtInSectionIds.rawFeatures,
      label: t("imageDetail.rawFeatures")
    });
  }

  const metadataEntriesCount = getPresentMetadataKeys(image.metadata).length;
  if (metadataEntriesCount > 0)
  {
    sections.push({
      id: builtInSectionIds.metadata,
      label: t("imageDetail.metadata"),
      badge: metadataEntriesCount > 1 ? metadataEntriesCount : undefined
    });
  }

  return sections;
}
