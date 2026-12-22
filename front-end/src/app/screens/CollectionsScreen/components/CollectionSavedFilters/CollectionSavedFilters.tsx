import { ReactElement, useMemo } from "react";
import { Badge, Flex, Group, Stack, Text } from "@mantine/core";
import {
  IconArrowsHorizontal,
  IconArrowsVertical,
  IconCalendarPlus,
  IconCalendarTime,
  IconFolders,
  IconLetterCase,
  IconWeight
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  Collection,
  SearchFeatures,
  SearchOriginNature,
  SearchProperties,
  SearchPropertyRange,
  SearchSortingProperty
} from "@picteus/ws-client";

import { useRepositories } from "app/hooks";
import { Common } from "app/components";


const SORT_ICON_SIZE = 14;
const CHIP_ICON_SIZE = 13;

type FilterChipItemType = {
  readonly key: string;
  readonly label?: string;
  readonly value: string;
  readonly icon?: ReactElement;
};

type CollectionSavedFiltersPropsType = {
  readonly collection: Collection;
};

function countFeatureConditions(features: SearchFeatures | undefined): number
{
  if (features === undefined)
  {
    return 0;
  }
  return features.conditions.length + countFeatureConditions(features.features);
}

function hasRangeValue(range: SearchPropertyRange | undefined): boolean
{
  return range !== undefined && (range.minimum !== undefined || range.maximum !== undefined);
}

function listActivePropertyLabels(
  properties: SearchProperties | undefined,
  translate: (key: string) => string
): string[]
{
  if (properties === undefined)
  {
    return [];
  }
  const labels: string[] = [];
  if (hasRangeValue(properties.width) === true)
  {
    labels.push(translate("field.width"));
  }
  if (hasRangeValue(properties.height) === true)
  {
    labels.push(translate("field.height"));
  }
  if (hasRangeValue(properties.weightInBytes) === true)
  {
    labels.push(translate("field.binarySize"));
  }
  if (hasRangeValue(properties.creationDate) === true)
  {
    labels.push(translate("field.createdOn"));
  }
  if (hasRangeValue(properties.modificationDate) === true)
  {
    labels.push(translate("field.modifiedOn"));
  }
  return labels;
}

function renderSortPropertyIcon(property: SearchSortingProperty): ReactElement
{
  switch (property)
  {
    case SearchSortingProperty.Name:
      return <IconLetterCase size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
    case SearchSortingProperty.CreationDate:
    case SearchSortingProperty.ImportDate:
      return <IconCalendarPlus size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
    case SearchSortingProperty.ModificationDate:
    case SearchSortingProperty.UpdateDate:
      return <IconCalendarTime size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
    case SearchSortingProperty.BinarySize:
      return <IconWeight size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
    case SearchSortingProperty.Width:
      return <IconArrowsHorizontal size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
    case SearchSortingProperty.Height:
      return <IconArrowsVertical size={SORT_ICON_SIZE} stroke={Common.IconStrokeSize}/>;
  }
}

function resolveSortDirectionKey(property: SearchSortingProperty, isAscending: boolean): string
{
  if (property === SearchSortingProperty.Name)
  {
    return isAscending === true
      ? "collectionsScreen.drawer.sortDirections.alphabeticalAsc"
      : "collectionsScreen.drawer.sortDirections.alphabeticalDesc";
  }
  if (
    property === SearchSortingProperty.CreationDate
    || property === SearchSortingProperty.ModificationDate
    || property === SearchSortingProperty.ImportDate
    || property === SearchSortingProperty.UpdateDate
  )
  {
    return isAscending === true
      ? "collectionsScreen.drawer.sortDirections.dateAsc"
      : "collectionsScreen.drawer.sortDirections.dateDesc";
  }
  return isAscending === true
    ? "collectionsScreen.drawer.sortDirections.numericAsc"
    : "collectionsScreen.drawer.sortDirections.numericDesc";
}

export default function CollectionSavedFilters({ collection }: CollectionSavedFiltersPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: repositories = [] } = useRepositories();

  const repositoryNamesById = useMemo<Map<string, string>>(
    () => new Map<string, string>(repositories.map(repository => [ repository.id, repository.name ])),
    [ repositories ]
  );

  const filterChips = useMemo<FilterChipItemType[]>(() =>
  {
    const chips: FilterChipItemType[] = [];
    const { origin, criteria } = collection.filter;

    if (origin?.kind === SearchOriginNature.Repositories && origin.ids.length > 0)
    {
      const repositoryNames = origin.ids
        .map(repositoryId => repositoryNamesById.get(repositoryId) ?? repositoryId)
        .join(", ");
      chips.push({
        key: "repositories",
        label: t("collectionsScreen.drawer.filterRepository"),
        value: repositoryNames,
        icon: <IconFolders size={CHIP_ICON_SIZE} stroke={Common.IconStrokeSize}/>
      });
    }

    if (criteria?.formats !== undefined && criteria.formats.length > 0)
    {
      chips.push({
        key: "formats",
        label: t("collectionsScreen.drawer.filterFormat"),
        value: criteria.formats.map(format => format.toUpperCase()).join(", ")
      });
    }

    if (criteria?.keyword?.text !== undefined && criteria.keyword.text.trim().length > 0)
    {
      chips.push({
        key: "keyword",
        label: t("collectionsScreen.drawer.filterKeyword"),
        value: criteria.keyword.text.trim()
      });
    }

    if (criteria?.tags !== undefined && criteria.tags.values.length > 0)
    {
      chips.push({
        key: "tags",
        label: t("collectionsScreen.drawer.filterTags"),
        value: criteria.tags.values.join(", ")
      });
    }

    const featureConditionCount = countFeatureConditions(criteria?.features);
    if (featureConditionCount > 0)
    {
      chips.push({
        key: "features",
        label: t("collectionsScreen.drawer.filterFeatures"),
        value: t("collectionsScreen.drawer.filterFeatureConditions", { count: featureConditionCount })
      });
    }

    const activePropertyLabels = listActivePropertyLabels(criteria?.properties, key => t(key));
    if (activePropertyLabels.length > 0)
    {
      chips.push({
        key: "properties",
        label: t("collectionsScreen.drawer.filterProperties"),
        value: activePropertyLabels.join(", ")
      });
    }

    if (chips.length === 0)
    {
      chips.push({
        key: "all",
        value: t("collectionsScreen.drawer.allImagesFilter")
      });
    }

    return chips;
  }, [ collection.filter, repositoryNamesById, t ]);

  const sorting = collection.filter.sorting;
  const sortDescription = useMemo<string | undefined>(() =>
  {
    if (sorting === undefined)
    {
      return undefined;
    }
    const isAscending = sorting.isAscending ?? true;
    const propertyLabel = t(`collectionsScreen.drawer.sortProperties.${sorting.property}`);
    const directionLabel = t(resolveSortDirectionKey(sorting.property, isAscending));
    return t("collectionsScreen.drawer.sortedByLine", {
      property: propertyLabel,
      direction: directionLabel
    });
  }, [ sorting, t ]);

  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>
        {t("collectionsScreen.drawer.savedFilters")}
      </Text>
      <Flex gap={6} wrap="wrap">
        {filterChips.map(chip => (
          <Badge
            key={chip.key}
            variant="light"
            color="gray"
            radius="xl"
            size="md"
            tt="none"
            fw={400}
            c="var(--mantine-color-text)"
            bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
            leftSection={chip.icon}
          >
            {chip.label !== undefined ? (
              <>
                <Text component="span" size="xs" c="dimmed">
                  {`${chip.label}: `}
                </Text>
                <Text component="span" size="xs" fw={600}>
                  {chip.value}
                </Text>
              </>
            ) : (
              <Text component="span" size="xs" fw={500}>
                {chip.value}
              </Text>
            )}
          </Badge>
        ))}
      </Flex>
      {sorting !== undefined && sortDescription !== undefined && (
        <Group gap={6} align="center" wrap="nowrap" c="dimmed">
          {renderSortPropertyIcon(sorting.property)}
          <Text size="xs" c="dimmed">
            {sortDescription}
          </Text>
        </Group>
      )}
      <Text size="xs" c="dimmed" lh={1.45}>
        {t("collectionsScreen.drawer.savedFiltersHelper")}
      </Text>
    </Stack>
  );
}
