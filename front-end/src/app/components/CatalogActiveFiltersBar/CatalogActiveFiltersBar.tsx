import { ReactElement } from "react";
import { Flex, Pill, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import ActionLink from "../ActionLink/ActionLink.tsx";


export type CatalogActiveFilterPillType = {
  readonly key: string;
  readonly label: string;
  readonly isDimmed?: boolean;
  readonly onRemove: () => void;
};

type CatalogActiveFiltersBarPropsType = {
  readonly pills: readonly CatalogActiveFilterPillType[];
  readonly shownCount: number;
  readonly totalCount: number;
  readonly onClearAllFilters: () => void;
};

export default function CatalogActiveFiltersBar({
  pills,
  shownCount,
  totalCount,
  onClearAllFilters
}: CatalogActiveFiltersBarPropsType): ReactElement | null
{
  const [ t ] = useTranslation();

  if (pills.length === 0)
  {
    return null;
  }

  return (
    <Flex justify="space-between" align="center" gap="sm" wrap="wrap">
      <Flex align="center" gap="xs" wrap="wrap">
        {pills.map(pill => (
          <Pill
            key={pill.key}
            withRemoveButton
            onRemove={pill.onRemove}
            opacity={pill.isDimmed === true ? 0.6 : undefined}
          >
            {pill.label}
          </Pill>
        ))}
        <ActionLink
          size="xs"
          onClick={onClearAllFilters}
        >
          {t("catalog.filters.clearFilters")}
        </ActionLink>
      </Flex>
      <Text size="xs" c="dimmed">
        {t("catalog.filters.resultsCounter", { shown: shownCount, total: totalCount })}
      </Text>
    </Flex>
  );
}
