import { ReactElement } from "react";
import { ActionIcon, Box, Button, Flex, Menu, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { IconCheck, IconChevronDown, IconSortAscending, IconSortDescending } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import Common from "../Common/Common.ts";
import {
  DEFAULT_FLOATING_HEIGHT_MIDDLEWARES,
  FLOATING_DROPDOWN_MAX_HEIGHT
} from "../FloatingDropdown/FloatingDropdown.ts";


const DEFAULT_MENU_WIDTH = 300;
const SMALL_MENU_WIDTH = 250;

export type SortCriterionOptionType<TCriterion extends string> = {
  readonly value: TCriterion;
  readonly label: string;
  readonly description?: string;
  readonly icon: ReactElement;
};

type SortControlPropsType<TCriterion extends string> = {
  readonly criteria: readonly SortCriterionOptionType<TCriterion>[];
  readonly value: TCriterion;
  readonly isAscending: boolean;
  readonly onCriterionChange: (criterion: TCriterion) => void;
  readonly onDirectionToggle: () => void;
  readonly size?: "xs" | "sm";
  readonly menuWidth?: number;
  readonly menuNote?: string;
};

export default function SortControl<TCriterion extends string>({
  criteria,
  value,
  isAscending,
  onCriterionChange,
  onDirectionToggle,
  size = "sm",
  menuWidth,
  menuNote
}: SortControlPropsType<TCriterion>): ReactElement
{
  const [ t ] = useTranslation();
  const isSmall = size === "xs";
  const resolvedMenuWidth = menuWidth ?? (isSmall === true ? SMALL_MENU_WIDTH : DEFAULT_MENU_WIDTH);
  const activeCriterion = criteria.find(criterion => criterion.value === value) ?? criteria[0];
  const activeCheckIcon = (
    <IconCheck
      size={Common.IconXSmallSize}
      stroke={Common.IconStrokeSize}
      color="var(--mantine-color-blue-filled)"
    />
  );

  return (
    <Flex gap={6} align="center">
      <Menu shadow="md" width={resolvedMenuWidth} withinPortal middlewares={DEFAULT_FLOATING_HEIGHT_MIDDLEWARES}>
        <Menu.Target>
          <Button
            variant="default"
            size={size}
            leftSection={activeCriterion.icon}
            rightSection={<IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          >
            <Box ta="left">
              <Text component="span" display="block" size={size} fw={500}>
                {activeCriterion.label}
              </Text>
              {/* Zero-height sizers reserve the widest criterion label width without shifting on selection change */}
              {criteria.map(criterion => (
                <Text
                  key={criterion.value}
                  component="span"
                  display="block"
                  size={size}
                  fw={500}
                  h={0}
                  lh={0}
                  opacity={0}
                >
                  {criterion.label}
                </Text>
              ))}
            </Box>
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <ScrollArea.Autosize mah={FLOATING_DROPDOWN_MAX_HEIGHT}>
            {criteria.map(criterion =>
            {
              const isActive = value === criterion.value;
              if (criterion.description !== undefined)
              {
                return (
                  <Menu.Item
                    key={criterion.value}
                    py={isSmall === true ? 6 : "xs"}
                    px={isSmall === true ? "xs" : "sm"}
                    bg={isActive === true ? "light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-5))" : undefined}
                    onClick={() => onCriterionChange(criterion.value)}
                  >
                    <Flex align="flex-start" gap={isSmall === true ? "xs" : "sm"}>
                      <Flex pt={2} c="dimmed" display="inline-flex" flex="0 0 auto">
                        {criterion.icon}
                      </Flex>
                      <Stack gap={2} flex={1} miw={0}>
                        <Text size={size} fw={isActive === true ? 500 : 400}>
                          {criterion.label}
                        </Text>
                        <Text fz={isSmall === true ? 11 : "xs"} c="dimmed" lh={1.35}>
                          {criterion.description}
                        </Text>
                      </Stack>
                      <Flex w={Common.IconXSmallSize} pt={2} display="inline-flex" justify="flex-end" flex="0 0 auto">
                        {isActive === true && activeCheckIcon}
                      </Flex>
                    </Flex>
                  </Menu.Item>
                );
              }

              return (
                <Menu.Item
                  key={criterion.value}
                  fz={isSmall === true ? "xs" : undefined}
                  leftSection={criterion.icon}
                  rightSection={isActive === true ? activeCheckIcon : undefined}
                  onClick={() => onCriterionChange(criterion.value)}
                >
                  {criterion.label}
                </Menu.Item>
              );
            })}
            {menuNote !== undefined && (
              <Text size="xs" c="dimmed" px="sm" pt="xs" pb={6} lh={1.35}>
                {menuNote}
              </Text>
            )}
          </ScrollArea.Autosize>
        </Menu.Dropdown>
      </Menu>
      <Tooltip label={isAscending === true ? t("sort.ascending") : t("sort.descending")}>
        <ActionIcon
          variant="default"
          size={isSmall === true ? "input-xs" : "lg"}
          onClick={onDirectionToggle}
        >
          {isAscending === true ? (
            <IconSortAscending size={isSmall === true ? 15 : 18} stroke={Common.IconStrokeSize}/>
          ) : (
            <IconSortDescending size={isSmall === true ? 15 : 18} stroke={Common.IconStrokeSize}/>
          )}
        </ActionIcon>
      </Tooltip>
    </Flex>
  );
}
