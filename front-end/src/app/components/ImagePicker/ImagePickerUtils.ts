import { ImageFormat, SearchFilter, SearchOriginNature, SearchSortingProperty } from "@picteus/ws-client";
import { type TFunction } from "i18next";


export type ImagePickerCountRangeType =
  {
    readonly minimum?: number;
    readonly maximum?: number;
  };

export type ImagePickerConstraintsType =
  {
    readonly countRange?: ImagePickerCountRangeType;
    readonly withTags?: readonly string[];
    readonly acceptedFormats?: readonly ImageFormat[];
  };

export type ImagePickerEmptyStateType =
  {
    readonly title: string;
    readonly description: string;
  };

export function isSingleImageSelection(countRange?: ImagePickerCountRangeType): boolean
{
  return countRange?.maximum === 1;
}

export function isMaximumSelectionReached(
  countRange: ImagePickerCountRangeType | undefined,
  selectedCount: number
): boolean
{
  if (isSingleImageSelection(countRange) === true)
  {
    return false;
  }
  return countRange?.maximum !== undefined && selectedCount >= countRange.maximum;
}

export function normalizeTagsKey(withTags?: readonly string[]): string
{
  if (!withTags || withTags.length === 0)
  {
    return "";
  }
  return [ ...withTags ].sort().join(",");
}

export function normalizeFormatsKey(acceptedFormats?: readonly ImageFormat[]): string
{
  if (!acceptedFormats || acceptedFormats.length === 0)
  {
    return "";
  }
  return [ ...acceptedFormats ].sort().join(",");
}

export function buildPickerConstraintsKey(constraints?: ImagePickerConstraintsType): string
{
  const tagsKey = normalizeTagsKey(constraints?.withTags);
  const formatsKey = normalizeFormatsKey(constraints?.acceptedFormats);
  if (tagsKey.length === 0 && formatsKey.length === 0)
  {
    return "";
  }
  return `${tagsKey}|${formatsKey}`;
}

export function formatAcceptedFormatsList(acceptedFormats?: readonly ImageFormat[]): string | undefined
{
  if (acceptedFormats === undefined || acceptedFormats.length === 0)
  {
    return undefined;
  }
  return acceptedFormats.map(format => format.toUpperCase()).join(", ");
}

export function formatCountRangeHint(
  countRange: ImagePickerCountRangeType | undefined,
  translate: TFunction
): string | undefined
{
  const effectiveMinimum = countRange?.minimum !== undefined && countRange.minimum > 0 ? countRange.minimum : 0;
  const maximumCount = countRange?.maximum;
  if (maximumCount !== undefined)
  {
    if (effectiveMinimum === maximumCount)
    {
      return translate("imagePicker.constraintExactCount", { count: maximumCount });
    }
    if (effectiveMinimum > 0)
    {
      return translate("imagePicker.constraintRangeCount", { min: effectiveMinimum, max: maximumCount });
    }
    return translate("imagePicker.constraintMaximumCount", { max: maximumCount });
  }
  if (effectiveMinimum > 0)
  {
    return translate("imagePicker.constraintMinimumCount", { min: effectiveMinimum });
  }
  return undefined;
}

type ImagePickerEmptyStateScopeType = "library" | "collection" | "repository";

const EMPTY_STATE_DESCRIPTION_KEYS: Record<ImagePickerEmptyStateScopeType, {
  readonly tagsAndFormats: string;
  readonly tags: string;
  readonly formats: string;
}> =
  {
    library:
      {
        tagsAndFormats: "imagePicker.emptyMatchingTagsAndFormatsDescription",
        tags: "imagePicker.emptyMatchingTagsDescription",
        formats: "imagePicker.emptyMatchingFormatsDescription"
      },
    collection:
      {
        tagsAndFormats: "imagePicker.emptyCollectionMatchingTagsAndFormatsDescription",
        tags: "imagePicker.emptyCollectionMatchingTagsDescription",
        formats: "imagePicker.emptyCollectionMatchingFormatsDescription"
      },
    repository:
      {
        tagsAndFormats: "imagePicker.emptyRepositoryMatchingTagsAndFormatsDescription",
        tags: "imagePicker.emptyRepositoryMatchingTagsDescription",
        formats: "imagePicker.emptyRepositoryMatchingFormatsDescription"
      }
  };

export function resolveEmptyStateForConstraints(
  constraints: ImagePickerConstraintsType | undefined,
  scope: ImagePickerEmptyStateScopeType,
  translate: TFunction
): ImagePickerEmptyStateType | undefined
{
  const withTags = constraints?.withTags;
  const hasTagFilter = withTags !== undefined && withTags.length > 0;
  const formatsLabel = formatAcceptedFormatsList(constraints?.acceptedFormats);
  const hasFormatFilter = formatsLabel !== undefined;
  if (hasTagFilter === false && hasFormatFilter === false)
  {
    return undefined;
  }

  const title = translate("imagePicker.emptyMatchingConstraintsTitle");
  const descriptionKeys = EMPTY_STATE_DESCRIPTION_KEYS[scope];
  if (hasTagFilter === true && hasFormatFilter === true)
  {
    return {
      title,
      description: translate(descriptionKeys.tagsAndFormats, { tags: withTags.join(", "), formats: formatsLabel })
    };
  }
  if (hasTagFilter === true)
  {
    return {
      title,
      description: translate(descriptionKeys.tags, { tags: withTags.join(", ") })
    };
  }
  return {
    title,
    description: translate(descriptionKeys.formats, { formats: formatsLabel })
  };
}

function mergeConstraintValues<T>(
  existingValues: readonly T[] | undefined,
  requiredValues: readonly T[]
): T[]
{
  if (existingValues !== undefined && existingValues.length > 0)
  {
    const intersection = existingValues.filter(value => requiredValues.includes(value));
    return intersection.length > 0 ? intersection : [ ...requiredValues ];
  }
  return [ ...requiredValues ];
}

export function buildSearchFilterWithConstraints(
  baseFilter: SearchFilter | undefined,
  constraints?: ImagePickerConstraintsType
): SearchFilter | undefined
{
  const withTags = constraints?.withTags;
  const acceptedFormats = constraints?.acceptedFormats;
  const hasTags = withTags !== undefined && withTags.length > 0;
  const hasFormats = acceptedFormats !== undefined && acceptedFormats.length > 0;
  if (hasTags === false && hasFormats === false)
  {
    return baseFilter;
  }

  const nextTagsCriteria = hasTags === true
    ? {
      ...baseFilter?.criteria?.tags,
      values: mergeConstraintValues(baseFilter?.criteria?.tags?.values, withTags)
    }
    : baseFilter?.criteria?.tags;

  const nextFormats = hasFormats === true
    ? mergeConstraintValues(baseFilter?.criteria?.formats, acceptedFormats)
    : baseFilter?.criteria?.formats;

  return {
    ...baseFilter,
    criteria:
      {
        ...baseFilter?.criteria,
        ...(nextTagsCriteria !== undefined ? { tags: nextTagsCriteria } : undefined),
        ...(nextFormats !== undefined ? { formats: nextFormats } : undefined)
      }
  };
}

export function buildLibraryNewestFirstSearchFilter(constraints?: ImagePickerConstraintsType): SearchFilter
{
  const baseFilter: SearchFilter =
    {
      sorting:
        {
          property: SearchSortingProperty.ImportDate,
          isAscending: false
        }
    };
  return buildSearchFilterWithConstraints(baseFilter, constraints) ?? baseFilter;
}

export function buildRepositorySearchFilter(repositoryId: string): SearchFilter
{
  return {
    origin:
      {
        kind: SearchOriginNature.Repositories,
        ids: [ repositoryId ]
      },
    sorting:
      {
        property: SearchSortingProperty.ImportDate,
        isAscending: false
      }
  };
}
