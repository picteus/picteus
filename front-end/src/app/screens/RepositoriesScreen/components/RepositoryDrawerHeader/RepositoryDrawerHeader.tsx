import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { Repository } from "@picteus/ws-client";

import { useExtensionDisplayName } from "app/hooks";
import { RepositoriesService } from "app/services";
import { CatalogDetailDrawerHeader, ExtensionIcon, RepositoryIcon } from "app/components";

import RepositoryMenu from "../RepositoryMenu/RepositoryMenu.tsx";


type RepositoryDrawerHeaderPropsType = {
  readonly repository: Repository;
  readonly imageCount: number | undefined;
  readonly onEdit: (repository: Repository) => void;
  readonly onUploadImages: (repository: Repository) => void;
  readonly onViewImages: () => void;
  readonly onViewInExplore: () => void;
  readonly onOpenInNewWindow: () => void;
  readonly onDeleted: () => void;
};

export default function RepositoryDrawerHeader({
  repository,
  imageCount,
  onEdit,
  onUploadImages,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onDeleted
}: RepositoryDrawerHeaderPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const extensionDisplayName = useExtensionDisplayName(repository.extensionId);

  const isFromExtension = RepositoriesService.isFromExtension(repository) === true && repository.extensionId !== undefined;
  const subtitle = isFromExtension === true
    ? t("repositoryScreen.addedBy", { name: extensionDisplayName ?? repository.extensionId })
    : t("repositoryScreen.drawer.addedByYou");

  return (
    <CatalogDetailDrawerHeader
      icon={isFromExtension === true && repository.extensionId !== undefined ? (
        <ExtensionIcon idOrExtension={repository.extensionId} size="lg"/>
      ) : (
        <RepositoryIcon repository={repository} size="sm"/>
      )}
      isIconFramed={isFromExtension === false}
      title={repository.name}
      subtitle={subtitle}
      actions={(
        <RepositoryMenu
          repository={repository}
          imageCount={imageCount}
          onEdit={onEdit}
          onUploadImages={onUploadImages}
          onViewImages={onViewImages}
          onViewInExplore={onViewInExplore}
          onOpenInNewWindow={onOpenInNewWindow}
          onDeleted={onDeleted}
        />
      )}
    />
  );
}
