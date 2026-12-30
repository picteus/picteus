import { ReactElement } from "react";
import { Flex, SegmentedControl, SegmentedControlProps, Text } from "@mantine/core";


const MAX_DISPLAYED_COUNT = 99;

export type CountedSegmentedControlItemType<TValue extends string> =
  {
    readonly value: TValue;
    readonly label: string;
    readonly count: number;
  };

type CountedSegmentedControlPropsType<TValue extends string> =
  Omit<SegmentedControlProps, "data" | "value" | "onChange"> &
  {
    readonly items: readonly CountedSegmentedControlItemType<TValue>[];
    readonly value: TValue;
    readonly onChange: (value: TValue) => void;
  };

export default function CountedSegmentedControl<TValue extends string>({
  items,
  value,
  onChange,
  ...segmentedControlProps
}: CountedSegmentedControlPropsType<TValue>): ReactElement
{
  const isSmall = segmentedControlProps.size === "xs";

  return (
    <SegmentedControl
      {...segmentedControlProps}
      value={value}
      onChange={selectedValue => onChange(selectedValue as TValue)}
      data={items.map(item => ({
        value: item.value,
        label: (
          <Flex gap={isSmall === true ? 4 : 6} align="center" justify="center" wrap="nowrap">
            <Text span inherit>
              {item.label}
            </Text>
            <Text
              span
              inherit
              c="dimmed"
              fw={400}
              ta="left"
              miw={isSmall === true ? "2ch" : "3ch"}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {item.count > MAX_DISPLAYED_COUNT ? `${MAX_DISPLAYED_COUNT}+` : item.count}
            </Text>
          </Flex>
        )
      }))}
    />
  );
}
