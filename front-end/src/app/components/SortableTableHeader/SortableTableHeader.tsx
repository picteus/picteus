import { CSSProperties, ReactElement } from "react";
import { Flex, StyleProp, Text, UnstyledButton } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconSelector } from "@tabler/icons-react";

import TableHeaderCell from "../TableHeaderCell/TableHeaderCell.tsx";


type SortableTableHeaderPropsType<TCriterion extends string> = {
  readonly criterion: TCriterion;
  readonly label: string;
  readonly activeCriterion: TCriterion;
  readonly isSortAscending: boolean;
  readonly onSort: (criterion: TCriterion) => void;
  readonly w?: StyleProp<CSSProperties["width"]>;
  readonly miw?: StyleProp<CSSProperties["minWidth"]>;
  readonly align?: "left" | "right";
};

export default function SortableTableHeader<TCriterion extends string>({
  criterion,
  label,
  activeCriterion,
  isSortAscending,
  onSort,
  w,
  miw,
  align = "left"
}: SortableTableHeaderPropsType<TCriterion>): ReactElement
{
  const isActive = activeCriterion === criterion;

  return (
    <TableHeaderCell w={w} miw={miw}>
      <Flex justify={align === "right" ? "flex-end" : "flex-start"}>
        <UnstyledButton display="flex" onClick={() => onSort(criterion)}>
          <Flex gap={4} align="center" wrap="nowrap">
            <Text fz={13} fw={500} c={isActive === true ? "var(--mantine-color-text)" : "dimmed"}>
              {label}
            </Text>
            <Flex
              align="center"
              c={isActive === true ? "var(--mantine-color-text)" : "light-dark(var(--mantine-color-gray-5), var(--mantine-color-dark-3))"}
            >
              {isActive === true ? (
                isSortAscending === true ? <IconArrowUp size={12}/> : <IconArrowDown size={12}/>
              ) : (
                <IconSelector size={12}/>
              )}
            </Flex>
          </Flex>
        </UnstyledButton>
      </Flex>
    </TableHeaderCell>
  );
}
