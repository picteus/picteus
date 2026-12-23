import { ReactElement, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { ExtensionCategory } from "@picteus/ws-client";

import { ExtensionFilterableStatusType, ExtensionsInstallScopeType } from "types";
import { CatalogActiveFilterPillType, CatalogActiveFiltersBar } from "app/components";


type ExtensionsActiveFiltersBarPropsType = {
  readonly installScope: ExtensionsInstallScopeType;
  readonly selectedCategories: readonly ExtensionCategory[];
  readonly selectedStatuses: readonly ExtensionFilterableStatusType[];
  readonly isFilteringUpdatesOnly: boolean;
  readonly shownCount: number;
  readonly totalCount: number;
  readonly onClearCategories: () => void;
  readonly onClearStatuses: () => void;
  readonly onClearUpdatesOnly: () => void;
  readonly onClearAllFilters: () => void;
};

export default function ExtensionsActiveFiltersBar({
  installScope,
  selectedCategories,
  selectedStatuses,
  isFilteringUpdatesOnly,
  shownCount,
  totalCount,
  onClearCategories,
  onClearStatuses,
  onClearUpdatesOnly,
  onClearAllFilters
}: ExtensionsActiveFiltersBarPropsType): ReactElement | null
{
  const [ t ] = useTranslation();

  const pills = useMemo<CatalogActiveFilterPillType[]>(() =>
  {
    const isStatusUnused = installScope === "notInstalled";
    const items: CatalogActiveFilterPillType[] = [];

    if (selectedCategories.length > 0)
    {
      const categoryLabels = selectedCategories
        .map(category => t(`extension.categories.${category}`))
        .join(", ");
      items.push({
        key: "categories",
        label: t("extensionsScreen.filters.categoryPill", { values: categoryLabels }),
        onRemove: onClearCategories
      });
    }

    if (selectedStatuses.length > 0)
    {
      const statusLabels = selectedStatuses
        .map(status => t(`extension.status.${status}`))
        .join(", ");
      items.push({
        key: "statuses",
        label: isStatusUnused === true
          ? t("extensionsScreen.filters.statusPillNotUsed", { values: statusLabels })
          : t("catalog.filters.statusPill", { values: statusLabels }),
        isDimmed: isStatusUnused,
        onRemove: onClearStatuses
      });
    }

    if (isFilteringUpdatesOnly === true)
    {
      items.push({
        key: "updatesOnly",
        label: isStatusUnused === true
          ? t("extensionsScreen.filters.updatesOnlyPillNotUsed")
          : t("extensionsScreen.filters.updatesOnlyPill"),
        isDimmed: isStatusUnused,
        onRemove: onClearUpdatesOnly
      });
    }

    return items;
  }, [
    installScope,
    selectedCategories,
    selectedStatuses,
    isFilteringUpdatesOnly,
    onClearCategories,
    onClearStatuses,
    onClearUpdatesOnly,
    t
  ]);

  return (
    <CatalogActiveFiltersBar
      pills={pills}
      shownCount={shownCount}
      totalCount={totalCount}
      onClearAllFilters={onClearAllFilters}
    />
  );
}
