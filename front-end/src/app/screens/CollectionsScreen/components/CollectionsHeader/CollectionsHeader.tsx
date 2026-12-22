import { ReactElement } from "react";
import { Button, Group, Menu, Stack, Text } from "@mantine/core";
import { IconArrowRight, IconChevronDown, IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { CollectionKindType } from "types";
import { CollectionIcon, Common, IconTile, ScreenHeader } from "app/components";


const NEW_COLLECTION_MENU_WIDTH = 340;
const NEW_MENU_ICON_TILE_EDGE = 34;
const NEW_MENU_ICON_SIZE = 18;

type CollectionsHeaderPropsType = {
  readonly collectionsCount: number;
  readonly onNewSmartCollection: () => void;
  readonly onNewManualCollection: () => void;
};

type NewCollectionOptionType = {
  readonly kind: CollectionKindType;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly onClick: () => void;
};

export default function CollectionsHeader({
  collectionsCount,
  onNewSmartCollection,
  onNewManualCollection
}: CollectionsHeaderPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const options: readonly NewCollectionOptionType[] = [
    {
      kind: "smart",
      titleKey: "collectionsScreen.kind.smartFull",
      descriptionKey: "collectionsScreen.newMenu.smartDescription",
      onClick: onNewSmartCollection
    },
    {
      kind: "manual",
      titleKey: "collectionsScreen.kind.manualFull",
      descriptionKey: "collectionsScreen.newMenu.manualDescription",
      onClick: onNewManualCollection
    }
  ];

  return (
    <ScreenHeader
      title={t("collectionsScreen.title")}
      countLabel={t("collectionsScreen.collectionsCount", { count: collectionsCount })}
      subtitle={t("collectionsScreen.subtitle")}
      actions={(
        <Menu shadow="md" width={NEW_COLLECTION_MENU_WIDTH} position="bottom-end" withinPortal>
          <Menu.Target>
            <Button
              leftSection={<IconPlus size={18} stroke={Common.IconStrokeSize}/>}
              rightSection={<IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
            >
              {t("collectionsScreen.newCollection")}
            </Button>
          </Menu.Target>
          <Menu.Dropdown p={6}>
            {options.map(option => (
              <Menu.Item key={option.kind} py="xs" px="sm" onClick={option.onClick}>
                <Group gap="sm" align="center" wrap="nowrap">
                  <IconTile
                    size={NEW_MENU_ICON_TILE_EDGE}
                    isBordered={false}
                    bg="light-dark(var(--mantine-color-blue-0), var(--mantine-color-blue-light))"
                  >
                    <CollectionIcon
                      kind={option.kind}
                      size={NEW_MENU_ICON_SIZE}
                      color="var(--mantine-color-blue-filled)"
                    />
                  </IconTile>
                  <Stack gap={2} flex={1} miw={0}>
                    <Text size="sm" fw={600}>
                      {t(option.titleKey)}
                    </Text>
                    <Text size="xs" c="dimmed" lh={1.4}>
                      {t(option.descriptionKey)}
                    </Text>
                  </Stack>
                  <IconArrowRight
                    size={Common.IconXSmallSize}
                    stroke={Common.IconStrokeSize}
                    color="var(--mantine-color-dimmed)"
                    style={{ flexShrink: 0 }}
                  />
                </Group>
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
    />
  );
}
