import { ReactElement, ReactNode } from "react";
import { Badge, Box, Button, Checkbox, Divider, Flex, Popover, ScrollArea, Stack, Text } from "@mantine/core";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import ActionLink from "../ActionLink/ActionLink.tsx";
import Common from "../Common/Common.ts";
import {
  DEFAULT_FLOATING_HEIGHT_MIDDLEWARES,
  FLOATING_DROPDOWN_MAX_HEIGHT
} from "../FloatingDropdown/FloatingDropdown.ts";


type CatalogFiltersPopoverPropsType = {
  readonly activeGroupCount: number;
  readonly footerHint: string;
  readonly onClearAll: () => void;
  readonly children: ReactNode;
};

export default function CatalogFiltersPopover({
  activeGroupCount,
  footerHint,
  onClearAll,
  children
}: CatalogFiltersPopoverPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Popover
      width={310}
      position="bottom-start"
      shadow="md"
      withinPortal
      middlewares={DEFAULT_FLOATING_HEIGHT_MIDDLEWARES}
    >
      <Popover.Target>
        <Button
          variant="default"
          leftSection={<IconAdjustmentsHorizontal size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          rightSection={activeGroupCount > 0 ? (
            <Badge size="xs" circle color="blue" variant="filled">
              {activeGroupCount}
            </Badge>
          ) : undefined}
        >
          {t("filters.title")}
        </Button>
      </Popover.Target>
      <Popover.Dropdown p={0}>
        <ScrollArea.Autosize mah={FLOATING_DROPDOWN_MAX_HEIGHT} p="sm">
          <Stack gap="sm">
            {children}

            <Divider/>

            <Stack gap="xs">
              <Text size="xs" c="dimmed">
                {footerHint}
              </Text>
              {activeGroupCount > 0 && (
                <ActionLink
                  size="sm"
                  onClick={onClearAll}
                >
                  {t("filters.clearAll")}
                </ActionLink>
              )}
            </Stack>
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}

type CatalogFilterSectionPropsType = {
  readonly title: string;
  readonly hint?: string;
  readonly isDimmed?: boolean;
  readonly children: ReactNode;
};

export function CatalogFilterSection({
  title,
  hint,
  isDimmed = false,
  children
}: CatalogFilterSectionPropsType): ReactElement
{
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} tt="uppercase" c="dimmed">
        {title}
      </Text>
      {hint !== undefined && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
      <Stack gap={6} opacity={isDimmed === true ? 0.5 : undefined}>
        {children}
      </Stack>
    </Stack>
  );
}

type CatalogFilterOptionRowPropsType = {
  readonly label: ReactNode;
  readonly count: number;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: () => void;
};

export function CatalogFilterOptionRow({
  label,
  count,
  checked,
  disabled = false,
  onChange
}: CatalogFilterOptionRowPropsType): ReactElement
{
  return (
    <Flex justify="space-between" align="center" gap="xs">
      <Checkbox
        size="sm"
        disabled={disabled}
        checked={checked}
        onChange={onChange}
        label={label}
      />
      <Text size="xs" c="dimmed">
        {count}
      </Text>
    </Flex>
  );
}

type CatalogFilterIconLabelPropsType = {
  readonly icon: ReactNode;
  readonly label: string;
};

export function CatalogFilterIconLabel({
  icon,
  label
}: CatalogFilterIconLabelPropsType): ReactElement
{
  return (
    <Flex align="center" gap={6}>
      {icon}
      <Text size="sm">{label}</Text>
    </Flex>
  );
}

type CatalogFilterStatusDotLabelPropsType = {
  readonly color: string;
  readonly label: string;
};

export function CatalogFilterStatusDotLabel({
  color,
  label
}: CatalogFilterStatusDotLabelPropsType): ReactElement
{
  return (
    <CatalogFilterIconLabel
      icon={<Box w={8} h={8} bg={`var(--mantine-color-${color}-filled)`} bdrs={8}/>}
      label={label}
    />
  );
}
