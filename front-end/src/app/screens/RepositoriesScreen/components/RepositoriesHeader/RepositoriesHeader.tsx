import { ReactElement } from "react";
import { Button, Group } from "@mantine/core";
import { IconPlus, IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Common, ScreenHeader } from "app/components";


type RepositoriesHeaderPropsType = {
  readonly repositoriesCount: number;
  readonly shownCount: number;
  readonly isFiltered: boolean;
  readonly canUploadImages: boolean;
  readonly onAddRepository: () => void;
  readonly onUploadImages: () => void;
};

export default function RepositoriesHeader({
  repositoriesCount,
  shownCount,
  isFiltered,
  canUploadImages,
  onAddRepository,
  onUploadImages
}: RepositoriesHeaderPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const countLabel = isFiltered === true
    ? t("repositoryScreen.repositoriesFilteredCount", { shown: shownCount, count: repositoriesCount })
    : t("repositoryScreen.repositoriesCount", { count: repositoriesCount });

  return (
    <ScreenHeader
      title={t("repositoryScreen.title")}
      countLabel={countLabel}
      subtitle={t("repositoryScreen.subtitle")}
      actions={(
        <Group gap="xs">
          <Button
            variant="default"
            disabled={canUploadImages === false}
            leftSection={<IconUpload size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
            onClick={onUploadImages}
          >
            {t("repositoryScreen.uploadImages")}
          </Button>
          <Button
            leftSection={<IconPlus size={20}/>}
            onClick={onAddRepository}
          >
            {t("repositoryScreen.addRepository")}
          </Button>
        </Group>
      )}
    />
  );
}
