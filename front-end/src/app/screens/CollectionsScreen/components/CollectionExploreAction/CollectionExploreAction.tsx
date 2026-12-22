import { MouseEvent, ReactElement } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconPhoto } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { Common } from "app/components";


type CollectionExploreActionPropsType = {
  readonly collection: Collection;
  readonly onViewInExplore: (collection: Collection) => void;
  readonly size: number;
  readonly className?: string;
};

export default function CollectionExploreAction({
  collection,
  onViewInExplore,
  size,
  className
}: CollectionExploreActionPropsType): ReactElement
{
  const [ t ] = useTranslation();

  function handleClick(event: MouseEvent<HTMLButtonElement>): void
  {
    event.stopPropagation();
    onViewInExplore(collection);
  }

  return (
    <Tooltip label={t("collectionsScreen.menu.viewInExplore")}>
      <ActionIcon
        variant="default"
        size={size}
        radius="sm"
        className={className}
        style={{ boxShadow: "var(--mantine-shadow-xs)" }}
        onClick={handleClick}
      >
        <IconPhoto size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      </ActionIcon>
    </Tooltip>
  );
}
