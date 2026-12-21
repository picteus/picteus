import { type ReactElement } from "react";
import { Button, Flex, Paper } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ActionLink, Common } from "app/components";


type ExtensionsUpdatesStripPropsType =
  {
    readonly updatesCount: number;
    readonly isUpdating: boolean;
    readonly onToggleUpdatesFilter: () => void;
    readonly onUpdateAll: () => void;
  };

export default function ExtensionsUpdatesStrip({
  updatesCount,
  isUpdating,
  onToggleUpdatesFilter,
  onUpdateAll
}: ExtensionsUpdatesStripPropsType): ReactElement | null
{
  const [ t ] = useTranslation();

  if (updatesCount === 0)
  {
    return null;
  }

  return (
    <Paper
      bg="var(--mantine-color-blue-light)"
      radius="sm"
      px="sm"
      py="xs"
    >
      <Flex align="center" justify="space-between" gap="sm" wrap="wrap">
        <ActionLink
          size="sm"
          c="var(--mantine-color-blue-light-color)"
          underline="always"
          leftSection={<IconArrowUp size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onToggleUpdatesFilter}
        >
          {t("extensionsScreen.updatesStrip.available", { count: updatesCount })}
        </ActionLink>
        <Button
          size="xs"
          color="blue"
          loading={isUpdating}
          disabled={isUpdating}
          onClick={onUpdateAll}
        >
          {t("extensionsScreen.updatesStrip.updateAll")}
        </Button>
      </Flex>
    </Paper>
  );
}
