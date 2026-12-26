import { type ReactElement, type ReactNode } from "react";
import { Divider, Flex, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import Common from "../Common/Common.ts";
import CopyText from "../CopyText/CopyText.tsx";
import DetailList from "../DetailList/DetailList.tsx";
import Drawer from "../Drawer/Drawer.tsx";
import FormatedDate from "../FormatedDate/FormatedDate.tsx";
import IconTile from "../IconTile/IconTile.tsx";


const CATALOG_DETAIL_DRAWER_WIDTH = 480;
const DRAWER_ICON_TILE_EDGE = Common.IconLargeSize;

const WRAP_ANYWHERE_STYLE =
  {
    overflowWrap: "anywhere"
  } as const;

type CatalogDetailDrawerHeaderPropsType = {
  readonly icon: ReactNode;
  readonly isIconFramed?: boolean;
  readonly title: string;
  readonly subtitle?: ReactNode;
  readonly actions?: ReactNode;
};

export function CatalogDetailDrawerHeader({
  icon,
  isIconFramed = true,
  title,
  subtitle,
  actions
}: CatalogDetailDrawerHeaderPropsType): ReactElement
{
  return (
    <Flex gap="sm" align="flex-start" wrap="nowrap" miw={0} flex={1}>
      {isIconFramed === true ? (
        <IconTile
          size={DRAWER_ICON_TILE_EDGE}
          isBordered={false}
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
        >
          {icon}
        </IconTile>
      ) : (
        icon
      )}
      <Stack gap={2} flex={1} miw={0}>
        <Text size="lg" fw={700} lh={1.3} style={WRAP_ANYWHERE_STYLE}>
          {title}
        </Text>
        {typeof subtitle === "string" ? (
          <Text size="xs" c="dimmed" truncate>{subtitle}</Text>
        ) : (
          subtitle
        )}
      </Stack>
      {actions}
    </Flex>
  );
}

type CatalogDetailMetadataType = {
  readonly id: string;
  readonly creationDate: number;
  readonly modificationDate: number;
};

type CatalogDetailDrawerPropsType = {
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly title?: ReactNode;
  readonly children: ReactNode;
};

type CatalogDetailDrawerContentPropsType = {
  readonly statusRow?: ReactNode;
  readonly beforeActions?: ReactNode;
  readonly actions?: ReactNode;
  readonly recentImagesAction?: ReactNode;
  readonly recentImages: ReactNode;
  readonly metadata: CatalogDetailMetadataType;
  readonly children?: ReactNode;
};

export function CatalogDetailDrawerContent({
  statusRow,
  beforeActions,
  actions,
  recentImagesAction,
  recentImages,
  metadata,
  children
}: CatalogDetailDrawerContentPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Stack gap="md">
      {statusRow}
      {beforeActions}
      {actions !== undefined && (
        <Stack gap="xs">
          {actions}
        </Stack>
      )}
      <Stack gap="xs">
        <Flex justify="space-between" align="center">
          <Text size="sm" fw={600}>{t("catalog.recentImages")}</Text>
          {recentImagesAction}
        </Flex>
        {recentImages}
      </Stack>
      <Divider/>
      {children}
      <DetailList
        gap="xs"
        align="center"
        items={[
          {
            label: t("field.id"),
            value: (
              <CopyText value={metadata.id} inline={true}>
                <Text size="sm">{metadata.id}</Text>
              </CopyText>
            )
          },
          {
            label: t("field.createdOn"),
            value: <FormatedDate timestamp={metadata.creationDate}/>
          },
          {
            label: t("field.modifiedOn"),
            value: <FormatedDate timestamp={metadata.modificationDate}/>
          }
        ]}
      />
    </Stack>
  );
}

export default function CatalogDetailDrawer({
  opened,
  onClose,
  title,
  children
}: CatalogDetailDrawerPropsType): ReactElement
{
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      size={CATALOG_DETAIL_DRAWER_WIDTH}
      title={title}
    >
      {children}
    </Drawer>
  );
}
