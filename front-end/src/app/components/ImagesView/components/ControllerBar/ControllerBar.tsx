import { type ReactElement, type ReactNode } from "react";
import { ActionIcon, Box, Flex, Tooltip } from "@mantine/core";
import { IconLayoutDashboard, IconPhoto } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Collection, type SearchFilter } from "@picteus/ws-client";

import { type ViewMode } from "types";
import { RefreshButton } from "app/components";

import CollectionsBar from "../CollectionsBar/CollectionsBar.tsx";
import FiltersBar from "../FiltersBar/FiltersBar.tsx";

import style from "./ControllerBar.module.scss";


type ControllerBarPropsType = {
  readonly children?: ReactNode;
  readonly withFilter: boolean;
  readonly lockedRepositoryId?: string;
  readonly withCollectionsBar: boolean;
  readonly selectedCollection: Collection | undefined;
  readonly filter: SearchFilter | undefined;
  readonly onSelectCollection: (collection: Collection) => void;
  readonly onFilterChange: (filter: SearchFilter) => void;
  readonly onClearAll: () => void;
  readonly withRefreshButton: boolean;
  readonly displayRefreshAlert: boolean;
  readonly onRefresh?: () => void;
  readonly viewMode: ViewMode;
  readonly onViewMode: (mode: ViewMode) => void;
};

export default function ControllerBar({
  children,
  withFilter,
  lockedRepositoryId,
  withCollectionsBar,
  selectedCollection,
  filter,
  onSelectCollection,
  onFilterChange,
  onClearAll,
  withRefreshButton,
  displayRefreshAlert,
  onRefresh,
  viewMode,
  onViewMode
}: ControllerBarPropsType): ReactElement
{
  const [ t ] = useTranslation();

  function handleOnRefresh(): void
  {
    onRefresh?.();
  }

  function renderLeft(): ReactElement
  {
    return (
      <Flex flex={1} miw={0} align="end">
        {children}
        {withFilter && (
          <Box flex={1} miw={0}>
            <FiltersBar
              lockedRepositoryId={lockedRepositoryId}
              filter={filter}
              onFilterChange={onFilterChange}
              onClearAll={onClearAll}
            >
              {withCollectionsBar === true && (
                <CollectionsBar
                  selectedCollection={selectedCollection}
                  searchFilter={filter}
                  onSelectCollection={onSelectCollection}
                />
              )}
            </FiltersBar>
          </Box>
        )}
      </Flex>
    );
  }

  function renderRight(): ReactElement
  {
    return (
      <Flex ml="sm" gap="xs">
        <ActionIcon.Group>
          <Tooltip label={t("imagesScreen.masonryView")}>
            <ActionIcon
              size="lg"
              variant={viewMode === "masonry" ? "filled" : "default"}
              onClick={() => onViewMode("masonry")}
            >
              <IconLayoutDashboard stroke={1.2}/>
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("imagesScreen.galleryView")}>
            <ActionIcon
              size="lg"
              variant={viewMode === "gallery" ? "filled" : "default"}
              onClick={() => onViewMode("gallery")}
            >
              <IconPhoto stroke={1.2}/>
            </ActionIcon>
          </Tooltip>
        </ActionIcon.Group>
        {withRefreshButton && (
          <RefreshButton
            alert={displayRefreshAlert}
            onRefresh={handleOnRefresh}
          />
        )}
      </Flex>
    );
  }

  return (
    <Flex className={style.content} align="end">
      {renderLeft()}
      {renderRight()}
    </Flex>
  );
}
