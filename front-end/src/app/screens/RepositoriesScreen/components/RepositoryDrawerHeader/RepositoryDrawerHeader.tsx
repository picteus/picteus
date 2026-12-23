import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { Repository } from "@picteus/ws-client";

import { useExtensionDisplayName } from "app/hooks";
import { RepositoriesService } from "app/services";
import { CatalogDetailDrawerHeader, RepositoryIcon } from "app/components";

import RepositoryMenu from "../RepositoryMenu/RepositoryMenu.tsx";


type RepositoryDrawerHeaderPropsType = {
  readonly repository: Repository;
  readonly imageCount: number | undefined;
  readonly onEdit: (repository: Repository) => void;
  readonly onViewImages: () => void;
  readonly onViewInExplore: () => void;
  readonly onOpenInNewWindow: () => void;
  readonly onDeleted: () => void;
};

export default function RepositoryDrawerHeader({
  repository,
  imageCount,
  onEdit,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onDeleted
}: RepositoryDrawerHeaderPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const extensionDisplayName = useExtensionDisplayName(repository.extensionId);

  const subtitle = RepositoriesService.isFromExtension(repository) === true && repository.extensionId !== undefined
    ? t("repositoryScreen.addedBy", { name: extensionDisplayName ?? repository.extensionId })
    : t("repositoryScreen.drawer.addedByYou");

  return (
    <CatalogDetailDrawerHeader
      icon={<RepositoryIcon repository={repository} size="md"/>}
      title={repository.name}
      subtitle={subtitle}
      actions={(
        <RepositoryMenu
          repository={repository}
          imageCount={imageCount}
          onEdit={onEdit}
          onViewImages={onViewImages}
          onViewInExplore={onViewInExplore}
          onOpenInNewWindow={onOpenInNewWindow}
          onDeleted={onDeleted}
        />
      )}
    />
  );
}
