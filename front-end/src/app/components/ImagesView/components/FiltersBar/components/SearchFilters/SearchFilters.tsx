import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  ComboboxItem,
  ComboboxLikeRenderOptionInput,
  Flex,
  Group,
  Input,
  Pill,
  Popover,
  ScrollArea,
  Stack,
  Tabs,
  Tooltip
} from "@mantine/core";
import {
  IconAdjustmentsHorizontal,
  IconBulb,
  IconFilter,
  IconListDetails,
  IconLock,
  IconSearch,
  IconTags,
  IconX
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { SearchFeatures, SearchProperties, SearchSortingProperty } from "@picteus/ws-client";

import { LocalFiltersType } from "types";
import { useContainerDimensions, useDebouncedCallback, useRepositories, useTags } from "app/hooks";
import { FiltersService, WithValueAndLabel } from "app/services";

import {
  Common,
  DEFAULT_FLOATING_HEIGHT_MIDDLEWARES,
  ExtensionIcon,
  FLOATING_DROPDOWN_MAX_HEIGHT,
  ImageTag
} from "app/components";
import { FeaturesQueryBuilder, FilterSelect, GeneralFilters, PropertiesFilters } from "../../components";

import style from "./SearchFilters.module.scss";


type SearchFiltersType = {
  filters?: LocalFiltersType;
  lockedRepositoryId?: string;
  onKeywordChange: (keyword: string) => void;
  onFilterChange: (key: string, value?: string[] | SearchProperties | SearchFeatures | SearchSortingProperty | ("-1" | "1")) => void;
  onClearAll: () => void;
};

export function SearchFilters({
  filters,
  lockedRepositoryId,
  onKeywordChange,
  onFilterChange,
  onClearAll
}: SearchFiltersType)
{
  const [ t ] = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useContainerDimensions(containerRef);
  const [ searchText, setSearchText ] = useState<string>(filters?.keyword ?? "");
  const isUserTypingRef = useRef<boolean>(false);
  const [ isOpened, setIsOpened ] = useState<boolean>(false);
  const { data: repositories = [] } = useRepositories();
  const { data: tags = [] } = useTags();

  const tagOptions = useMemo<WithValueAndLabel[]>(() =>
  {
    const uniqueValues = new Set<string>();
    const options: WithValueAndLabel[] = [];
    for (const tag of tags)
    {
      if (uniqueValues.has(tag.value) === false)
      {
        uniqueValues.add(tag.value);
        options.push({ value: tag.value, label: tag.value });
      }
    }
    return options;
  }, [ tags ]);

  const filterKeyword = filters?.keyword ?? "";

  useEffect(() =>
  {
    isUserTypingRef.current = false;
    setSearchText(filterKeyword);
  }, [ filterKeyword ]);

  const debouncedSearchCallback = useDebouncedCallback((nextSearchText: string): void =>
  {
    if (isUserTypingRef.current === false)
    {
      return;
    }
    isUserTypingRef.current = false;
    onKeywordChange(nextSearchText);
  }, 400);

  function renderActiveFiltersPills()
  {
    if (!filters)
    {
      return null;
    }
    const pills: ReactNode[] = [];
    if (filters.searchIn?.length > 0)
    {
      pills.push(
        <Pill key="searchIn" withRemoveButton onRemove={() => onFilterChange("searchIn")}>
          {`In: ${filters.searchIn.map(field => FiltersService.searchInOptions.find(option => option.value === field)?.label).join(", ")}`}
        </Pill>
      );
    }
    if (filters.repositories?.length > 0)
    {
      const isLocked = lockedRepositoryId !== undefined && filters.repositories.includes(lockedRepositoryId);
      pills.push(
        <Pill
          key="repositories"
          withRemoveButton={isLocked === false}
          onRemove={isLocked === false ? () => onFilterChange("repositories") : undefined}
        >
          <Group gap={4} wrap="nowrap">
            {isLocked === true && <IconLock size={12} stroke={Common.IconStrokeSize}/>}
            <span>{`${t("field.repositories")}: ${repositories.filter((repository) => filters.repositories?.includes(repository.id)).map((repository) => repository.name).join(", ")}`}</span>
          </Group>
        </Pill>
      );
    }
    if (filters.formats?.length > 0)
    {
      pills.push(
        <Pill key="formats" withRemoveButton onRemove={() => onFilterChange("formats")}>
          {`${t("field.formats")}: ${[ ...filters.formats ].join(", ")}`}
        </Pill>
      );
    }
    if (filters.tags?.length > 0)
    {
      pills.push(
        <Pill key="tags" withRemoveButton onRemove={() => onFilterChange("tags")}>
          <Group gap={4} wrap="nowrap">
            <span>{t("field.tags")}:</span>
            {filters.tags?.flatMap(tag =>
            {
              const extensionTags = tags.filter(anExtensionTag => anExtensionTag.value === tag);
              return extensionTags.map(extensionTag => (
                <ImageTag key={`${tag}-${extensionTag.id}`} tag={extensionTag} kind="plain"/>
              ));
            })}
          </Group>
        </Pill>
      );
    }
    if (filters.properties && Object.keys(filters.properties).length > 0)
    {
      pills.push(
        <Pill key="properties" withRemoveButton onRemove={() => onFilterChange("properties")}>
          {t("field.properties")} ({Object.keys(filters.properties).length})
        </Pill>
      );
    }
    if (filters.features && filters.features.conditions && filters.features.conditions.length > 0)
    {
      pills.push(
        <Pill key="features" withRemoveButton onRemove={() => onFilterChange("features")}>
          {t("field.features")} ({filters.features.conditions.length})
        </Pill>
      );
    }

    return pills;
  }

  const renderTagOption = ({ option }: ComboboxLikeRenderOptionInput<ComboboxItem>) =>
  {
    const extensionTags = tags.filter(tag => tag.value === option.value);
    return (
      <Group gap="sm">
        <Group gap={4}>
          {extensionTags.map(extensionTag => <ExtensionIcon key={extensionTag.id} idOrExtension={extensionTag.id}
                                                            size="xs"/>)}
        </Group>
        <span>{option.label}</span>
      </Group>
    );
  };

  return (<div ref={containerRef}>
    <Popover
      opened={isOpened}
      onChange={setIsOpened}
      width={width}
      position="bottom-end"
      withArrow
      shadow="xl"
      middlewares={DEFAULT_FLOATING_HEIGHT_MIDDLEWARES}
    >
      <Popover.Target>
        <Box w="100%" miw={0} onClick={() => setIsOpened(true)}>
          <Input
            component="div"
            multiline
            pointer
            radius="md"
            rightSectionPointerEvents="all"
            rightSectionWidth={64}
            classNames={{ input: style.container }}
            rightSection={
              <Flex gap={4} wrap="nowrap" align="center">
                {searchText || filters ? (
                  <ActionIcon
                    size="sm"
                    variant="transparent"
                    c="dimmed"
                    onClick={event =>
                    {
                      event.stopPropagation();
                      isUserTypingRef.current = false;
                      setSearchText("");
                      onClearAll();
                    }}
                  >
                    <IconX stroke={1.5} size={Common.IconXSmallSize}/>
                  </ActionIcon>
                ) : null}
                <Tooltip label={t("filters.title")}>
                  <ActionIcon
                    size="md"
                    variant="light"
                    onClick={(event) =>
                    {
                      event.stopPropagation();
                      setIsOpened(previous => !previous);
                    }}
                  >
                    <IconFilter stroke={1.5} size={Common.IconXSmallSize}/>
                  </ActionIcon>
                </Tooltip>
              </Flex>
            }
          >
            <Flex wrap="wrap" gap={6} align="center" className={style.wrapper}>
              <IconSearch stroke={1.5} size={Common.IconXSmallSize} color="gray"/>
              {renderActiveFiltersPills()}
              <input
                placeholder={renderActiveFiltersPills()?.length ? "" : t("field.search")}
                value={searchText}
                onChange={event =>
                {
                  const nextSearchText = event.target.value;
                  isUserTypingRef.current = true;
                  setSearchText(nextSearchText);
                  debouncedSearchCallback(nextSearchText);
                }}
                className={style.input}
              />
            </Flex>
          </Input>
        </Box>
      </Popover.Target>
      <Popover.Dropdown p={0}>
        <Stack gap={0} mah={FLOATING_DROPDOWN_MAX_HEIGHT}>
          <Tabs defaultValue="general" className={style.tabs}>
            <Group justify="space-between" align="center" pr="sm">
              <Tabs.List flex={1}>
                <Tabs.Tab
                  value="general"
                  leftSection={<IconAdjustmentsHorizontal size={Common.IconXSmallSize}
                                                          color="var(--mantine-color-blue-filled)"/>}
                >
                  {t("field.essentials")}
                </Tabs.Tab>
                <Tabs.Tab
                  value="tags"
                  leftSection={<IconTags size={Common.IconXSmallSize} color="var(--mantine-color-orange-filled)"/>}
                >
                  {t("field.tags")}
                </Tabs.Tab>
                <Tabs.Tab
                  value="features"
                  leftSection={<IconBulb size={Common.IconXSmallSize} color="var(--mantine-color-violet-filled)"/>}
                >
                  {t("field.features")}
                </Tabs.Tab>
                <Tabs.Tab
                  value="properties"
                  leftSection={<IconListDetails size={Common.IconXSmallSize}
                                                color="var(--mantine-color-green-filled)"/>}
                >
                  {t("field.properties")}
                </Tabs.Tab>
              </Tabs.List>
            </Group>
            <ScrollArea.Autosize flex={1} mih={0}>
            <Tabs.Panel value="general" p="md">
              {filters && (
                <GeneralFilters
                  repositories={repositories}
                  filters={filters}
                  lockedRepositoryId={lockedRepositoryId}
                  onChangeFilter={onFilterChange}
                />
              )}
            </Tabs.Panel>
            <Tabs.Panel value="tags" p="md">
              <Stack gap="xs">
                <FilterSelect
                  selectedValues={filters?.tags || []}
                  options={tagOptions}
                  renderOption={renderTagOption}
                  renderPill={({ option, value, onRemove }) =>
                  {
                    const tagValue = option?.value != null ? String(option.value) : (value != null ? String(value) : undefined);
                    if (!tagValue)
                    {
                      return null;
                    }
                    const extensionTags = tags.filter(anExtensionTag => anExtensionTag.value === tagValue);
                    return (
                      <Pill withRemoveButton onRemove={onRemove}>
                        <Group gap={4}>
                          {extensionTags.length > 0 ? (
                            extensionTags.map(extensionTag => (
                              <ImageTag key={`${tagValue}-${extensionTag.id}`} tag={extensionTag} kind="plain"/>
                            ))
                          ) : (
                            <span>{tagValue}</span>
                          )}
                        </Group>
                      </Pill>
                    );
                  }}
                  onChange={(values: string[]) => onFilterChange("tags", values)}
                />
              </Stack>
            </Tabs.Panel>
            <Tabs.Panel value="features" p="md">
              <FeaturesQueryBuilder
                searchFeatures={filters?.features}
                onChange={(features) => onFilterChange("features", features)}
              />
            </Tabs.Panel>
            <Tabs.Panel value="properties" p="md">
              <PropertiesFilters
                properties={filters?.properties}
                onChange={(props) => onFilterChange("properties", props)}
              />
            </Tabs.Panel>
            </ScrollArea.Autosize>
          </Tabs>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  </div>);
}
