import { type ReactElement } from "react";
import { Box, Flex, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity, RepositoryMode } from "@picteus/ws-client";

import {
  InteractiveCard,
  OverlayActionAnchor,
  RepositoryIdentity,
  VIEW_IMAGES_HOVER_CLASS,
  ViewImagesAction
} from "app/components";

import { RepositoryMenu, RepositoryPreviews, RepositoryStatusPill } from "..";


export type RepositoryCardActionsType = {
  readonly onOpen: (repository: Repository) => void;
  readonly onViewImages: (repository: Repository) => void;
  readonly onViewInExplore: (repository: Repository) => void;
  readonly onOpenInNewWindow: (repository: Repository) => void;
  readonly onUploadImages: (repository: Repository) => void;
  readonly onEdit: (repository: Repository) => void;
  readonly onDeleted: () => void;
};

type RepositoryCardPropsType = RepositoryCardActionsType & {
  readonly repository: Repository;
  readonly imageCount: number | undefined;
  readonly activity: RepositoryActivity | undefined;
};

export default function RepositoryCard({
  repository,
  imageCount,
  activity,
  onOpen,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onUploadImages,
  onEdit,
  onDeleted
}: RepositoryCardPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isDisabled = repository.mode === RepositoryMode.Disabled;
  const canViewImages = isDisabled === false && repository.available === true;

  return (
    <Box className={VIEW_IMAGES_HOVER_CLASS}>
      <InteractiveCard p={12} onClick={() => onOpen(repository)}>
        <Flex direction="column" gap={10}>
          <RepositoryIdentity
            repository={repository}
            footer={(
              <OverlayActionAnchor
                actions={canViewImages === true && (
                  <ViewImagesAction
                    onViewImages={() => onViewImages(repository)}
                    onViewInExplore={() => onViewInExplore(repository)}
                  />
                )}
              >
                <RepositoryMenu
                  repository={repository}
                  imageCount={imageCount}
                  onViewImages={() => onViewImages(repository)}
                  onViewInExplore={() => onViewInExplore(repository)}
                  onOpenInNewWindow={() => onOpenInNewWindow(repository)}
                  onUploadImages={onUploadImages}
                  onEdit={onEdit}
                  onDeleted={onDeleted}
                />
              </OverlayActionAnchor>
            )}
          />
          <RepositoryPreviews repositoryId={repository.id} count={3} edge={64}/>
          <Flex justify="space-between" align="center">
            <Text size="xs" c="dimmed">
              {imageCount !== undefined ? t("repositoryScreen.imagesCount", { count: imageCount }) : ""}
            </Text>
            <RepositoryStatusPill repository={repository} activity={activity}/>
          </Flex>
        </Flex>
      </InteractiveCard>
    </Box>
  );
}
