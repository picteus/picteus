import { ReactElement, useMemo, useState } from "react";
import { Divider } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ExtensionCategory } from "@picteus/ws-client";

import { ExtensionFilterableStatusType, ExtensionsInstallScopeType } from "types";
import { ExtensionsService } from "app/services";
import {
  CatalogFilterEmptyState,
  CatalogFilterIconLabel,
  CatalogFilterOptionRow,
  CatalogFilterSection,
  CatalogFiltersPopover,
  CatalogFilterStatusDotLabel,
  EXTENSION_STATUS_COLORS,
  SearchInput
} from "app/components";


type ExtensionsFiltersPopoverPropsType = {
  readonly installScope: ExtensionsInstallScopeType;
  readonly selectedCategories: readonly ExtensionCategory[];
  readonly selectedStatuses: readonly ExtensionFilterableStatusType[];
  readonly isFilteringUpdatesOnly: boolean;
  readonly categoryCounts: Readonly<Record<ExtensionCategory, number>>;
  readonly statusCounts: Readonly<Record<ExtensionFilterableStatusType, number>>;
  readonly updatesAvailableCount: number;
  readonly onToggleCategory: (category: ExtensionCategory) => void;
  readonly onToggleStatus: (status: ExtensionFilterableStatusType) => void;
  readonly onToggleUpdatesOnly: () => void;
  readonly onClearAll: () => void;
};

export default function ExtensionsFiltersPopover({
  installScope,
  selectedCategories,
  selectedStatuses,
  isFilteringUpdatesOnly,
  categoryCounts,
  statusCounts,
  updatesAvailableCount,
  onToggleCategory,
  onToggleStatus,
  onToggleUpdatesOnly,
  onClearAll
}: ExtensionsFiltersPopoverPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ categorySearch, setCategorySearch ] = useState<string>("");

  const activeGroupCount =
    (selectedCategories.length > 0 ? 1 : 0)
    + (selectedStatuses.length > 0 ? 1 : 0)
    + (isFilteringUpdatesOnly === true ? 1 : 0);
  const isInstalledOnlyFilterDisabled = installScope === "notInstalled";

  const visibleCategories = useMemo<ExtensionCategory[]>(() =>
  {
    const normalized = categorySearch.trim().toLowerCase();
    if (normalized.length === 0)
    {
      return [ ...ExtensionsService.allExtensionCategories ];
    }
    return ExtensionsService.allExtensionCategories.filter(category =>
      t(`extension.categories.${category}`).toLowerCase().includes(normalized)
    );
  }, [ categorySearch, t ]);

  return (
    <CatalogFiltersPopover
      activeGroupCount={activeGroupCount}
      footerHint={t("extensionsScreen.filters.footerHint")}
      onClearAll={onClearAll}
    >
      <CatalogFilterSection title={t("extensionsScreen.filters.categoryHeading")}>
        <SearchInput
          size="sm"
          w="100%"
          placeholder={t("extensionsScreen.filters.categorySearchPlaceholder")}
          value={categorySearch}
          onChange={setCategorySearch}
        />
        {visibleCategories.length === 0 ? (
          <CatalogFilterEmptyState
            message={t("extensionsScreen.filters.noMatchingCategories")}
            onClear={() => setCategorySearch("")}
          />
        ) : visibleCategories.map(category => (
          <CatalogFilterOptionRow
            key={category}
            label={t(`extension.categories.${category}`)}
            count={categoryCounts[category]}
            checked={selectedCategories.includes(category)}
            onChange={() => onToggleCategory(category)}
          />
        ))}
      </CatalogFilterSection>

      <Divider/>

      <CatalogFilterSection
        title={t("field.status")}
        hint={isInstalledOnlyFilterDisabled === true ? t("extensionsScreen.filters.statusNotUsedHint") : undefined}
        isDimmed={isInstalledOnlyFilterDisabled}
      >
        {ExtensionsService.filterableExtensionStatuses.map(status => (
          <CatalogFilterOptionRow
            key={status}
            disabled={isInstalledOnlyFilterDisabled}
            checked={selectedStatuses.includes(status)}
            onChange={() => onToggleStatus(status)}
            label={(
              <CatalogFilterStatusDotLabel
                color={EXTENSION_STATUS_COLORS[status]}
                label={t(`extension.status.${status}`)}
              />
            )}
            count={statusCounts[status]}
          />
        ))}
      </CatalogFilterSection>

      <Divider/>

      <CatalogFilterSection
        title={t("extensionsScreen.filters.updatesHeading")}
        isDimmed={isInstalledOnlyFilterDisabled}
      >
        <CatalogFilterOptionRow
          disabled={isInstalledOnlyFilterDisabled}
          checked={isFilteringUpdatesOnly}
          onChange={onToggleUpdatesOnly}
          label={(
            <CatalogFilterIconLabel
              icon={<IconArrowUp size={14} stroke={2} color="var(--mantine-color-blue-filled)"/>}
              label={t("extensionsScreen.filters.updateAvailable")}
            />
          )}
          count={updatesAvailableCount}
        />
      </CatalogFilterSection>
    </CatalogFiltersPopover>
  );
}
