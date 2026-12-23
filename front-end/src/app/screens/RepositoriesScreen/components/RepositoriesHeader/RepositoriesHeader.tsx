import { ReactElement } from "react";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ScreenHeader } from "app/components";


type RepositoriesHeaderPropsType = {
  readonly repositoriesCount: number;
  readonly shownCount: number;
  readonly isFiltered: boolean;
  readonly onAddRepository: () => void;
};

export default function RepositoriesHeader({
  repositoriesCount,
  shownCount,
  isFiltered,
  onAddRepository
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
        <Button
          leftSection={<IconPlus size={20}/>}
          onClick={onAddRepository}
        >
          {t("repositoryScreen.addRepository")}
        </Button>
      )}
    />
  );
}
