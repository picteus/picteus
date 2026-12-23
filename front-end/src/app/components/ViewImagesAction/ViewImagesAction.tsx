import { type MouseEvent, type ReactElement, type ReactNode } from "react";
import { ActionIcon, Box, Button, Flex, Group, Tooltip } from "@mantine/core";
import { IconPhotoSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { EntityIcons } from "../AppIcons/AppIcons.ts";
import Common from "../Common/Common.ts";

import style from "./ViewImagesAction.module.scss";


const ACTION_ICON_SIZE = 28;
const ACTION_ICON_STYLE = { boxShadow: "var(--mantine-shadow-xs)" } as const;

export const VIEW_IMAGES_HOVER_CLASS = style.hoverContainer;
export const VIEW_IMAGES_ROW_CLASS = style.clickableRow;

type ViewImagesActionPropsType = {
  readonly onViewImages: () => void;
  readonly onViewInExplore: () => void;
  readonly placement?: "inline" | "corner";
};

type OverlayActionAnchorPropsType = {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
};

type CatalogDrawerImageActionsPropsType = {
  readonly onViewImages: () => void;
  readonly onViewInExplore: () => void;
  readonly isDisabled?: boolean;
};

export function OverlayActionAnchor({
  actions,
  children
}: OverlayActionAnchorPropsType): ReactElement
{
  return (
    <Box className={style.inlineAnchor}>
      {actions}
      {children}
    </Box>
  );
}

export default function ViewImagesAction({
  onViewImages,
  onViewInExplore,
  placement = "inline"
}: ViewImagesActionPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const ImageIcon = EntityIcons.image;

  function handleActionClick(event: MouseEvent<HTMLButtonElement>, action: () => void): void
  {
    event.stopPropagation();
    action();
  }

  const actions = [
    {
      key: "viewImages",
      label: t("catalog.viewImages"),
      icon: <ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
      onClick: onViewImages
    },
    {
      key: "viewInExplore",
      label: t("catalog.viewInExplore"),
      icon: <IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
      onClick: onViewInExplore
    }
  ];

  const placementClassName = placement === "corner" ? style.cornerOverlay : style.inlineOverlay;

  return (
    <Flex gap={4} align="center" wrap="nowrap" className={`${style.overlayAction} ${placementClassName}`}>
      {actions.map(action => (
        <Tooltip key={action.key} label={action.label}>
          <ActionIcon
            variant="default"
            size={ACTION_ICON_SIZE}
            radius="sm"
            style={ACTION_ICON_STYLE}
            onClick={event => handleActionClick(event, action.onClick)}
          >
            {action.icon}
          </ActionIcon>
        </Tooltip>
      ))}
    </Flex>
  );
}

export function CatalogDrawerImageActions({
  onViewImages,
  onViewInExplore,
  isDisabled = false
}: CatalogDrawerImageActionsPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const ImageIcon = EntityIcons.image;

  return (
    <Group gap="xs" grow>
      <Button
        px="sm"
        disabled={isDisabled}
        leftSection={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={onViewImages}
      >
        {t("catalog.viewImages")}
      </Button>
      <Button
        px="sm"
        variant="default"
        disabled={isDisabled}
        leftSection={<IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={onViewInExplore}
      >
        {t("catalog.viewInExplore")}
      </Button>
    </Group>
  );
}
