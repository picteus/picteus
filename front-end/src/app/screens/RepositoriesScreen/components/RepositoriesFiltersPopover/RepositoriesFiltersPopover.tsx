import { ReactElement } from "react";
import { Divider } from "@mantine/core";
import { IconEye } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { RepositoryFilterableStatusType } from "types";
import { RepositoriesService } from "app/services";
import {
  CatalogFilterIconLabel,
  CatalogFilterOptionRow,
  CatalogFilterSection,
  CatalogFiltersPopover,
  CatalogFilterStatusDotLabel
} from "app/components";

import { REPOSITORY_STATUS_COLORS } from "../RepositoryStatusPill/RepositoryStatusPill.tsx";


type RepositoriesFiltersPopoverPropsType = {
  readonly selectedStatuses: readonly RepositoryFilterableStatusType[];
  readonly isFilteringWatchingOnly: boolean;
  readonly statusCounts: Readonly<Record<RepositoryFilterableStatusType, number>>;
  readonly watchingCount: number;
  readonly onToggleStatus: (status: RepositoryFilterableStatusType) => void;
  readonly onToggleWatchingOnly: () => void;
  readonly onClearAll: () => void;
};

export default function RepositoriesFiltersPopover({
  selectedStatuses,
  isFilteringWatchingOnly,
  statusCounts,
  watchingCount,
  onToggleStatus,
  onToggleWatchingOnly,
  onClearAll
}: RepositoriesFiltersPopoverPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const activeGroupCount =
    (selectedStatuses.length > 0 ? 1 : 0)
    + (isFilteringWatchingOnly === true ? 1 : 0);

  return (
    <CatalogFiltersPopover
      activeGroupCount={activeGroupCount}
      footerHint={t("repositoryScreen.filters.footerHint")}
      onClearAll={onClearAll}
    >
      <CatalogFilterSection title={t("field.status")}>
        {RepositoriesService.filterableRepositoryStatuses.map(status => (
          <CatalogFilterOptionRow
            key={status}
            checked={selectedStatuses.includes(status)}
            onChange={() => onToggleStatus(status)}
            label={(
              <CatalogFilterStatusDotLabel
                color={REPOSITORY_STATUS_COLORS[status]}
                label={t(`repositoryScreen.status.${status}`)}
              />
            )}
            count={statusCounts[status]}
          />
        ))}
      </CatalogFilterSection>

      <Divider/>

      <CatalogFilterSection title={t("repositoryScreen.filters.watchingHeading")}>
        <CatalogFilterOptionRow
          checked={isFilteringWatchingOnly}
          onChange={onToggleWatchingOnly}
          label={(
            <CatalogFilterIconLabel
              icon={<IconEye size={14} stroke={2} color="var(--mantine-color-blue-filled)"/>}
              label={t("repositoryScreen.filters.watchingLabel")}
            />
          )}
          count={watchingCount}
        />
      </CatalogFilterSection>
    </CatalogFiltersPopover>
  );
}
