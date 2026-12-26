import { type ReactElement } from "react";
import { Group, Text, UnstyledButton } from "@mantine/core";
import { spotlight } from "@mantine/spotlight";
import { IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ShortcutBadge } from "app/components";

import style from "./UniversalActionCenterAccessor.module.scss";


export default function UniversalActionCenterAccessor(): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <UnstyledButton
      className={style.accessor}
      onClick={spotlight.open}
      data-no-drag
    >
      <Group gap={6} wrap="nowrap" flex={1} miw={0} className={style.labelGroup}>
        <IconSearch size={14} className={style.searchIcon}/>
        <Text size="xs" c="dimmed" truncate flex={1}>
          {t("actionsCenter.searchOrJump")}
        </Text>
      </Group>
      <ShortcutBadge combo="mod + k" size="xs"/>
    </UnstyledButton>
  );
}
