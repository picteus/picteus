import { type ReactElement, type ReactNode } from "react";
import { DataList, type MantineSize, type MantineSpacing } from "@mantine/core";


const DEFAULT_LABEL_WIDTH = 104;

export type DetailListItemType = {
  readonly label: string;
  readonly value: ReactNode;
  readonly align?: "baseline" | "center";
};

type DetailListPropsType = {
  readonly items: readonly (DetailListItemType | false | null | undefined)[];
  readonly orientation?: "horizontal" | "vertical";
  readonly labelWidth?: number | string;
  readonly size?: MantineSize;
  readonly gap?: MantineSpacing;
  readonly align?: "baseline" | "center";
  readonly withDivider?: boolean;
};

function isDetailListItem(
  entry: DetailListItemType | false | null | undefined
): entry is DetailListItemType
{
  return entry !== false && entry !== null && entry !== undefined;
}

export default function DetailList({
  items,
  orientation = "horizontal",
  labelWidth = DEFAULT_LABEL_WIDTH,
  size = "sm",
  gap,
  align = "baseline",
  withDivider = false
}: DetailListPropsType): ReactElement | null
{
  const visibleItems = items.filter(isDetailListItem);
  if (visibleItems.length === 0)
  {
    return null;
  }

  const isVertical = orientation === "vertical";
  const effectiveGap = gap ?? (isVertical === true ? "md" : "sm");
  const labelOccurrences = new Map<string, number>();

  return (
    <DataList
      orientation={orientation}
      labelWidth={labelWidth}
      size={size}
      gap={effectiveGap}
      withDivider={withDivider}
      styles={isVertical === true
        ? {
          item: { gap: "var(--mantine-spacing-sm)" },
          itemLabel: { fontWeight: 600 }
        }
        : (align === "center" ? { item: { alignItems: "center" } } : undefined)}
    >
      {visibleItems.map(item =>
      {
        const occurrence = labelOccurrences.get(item.label) ?? 0;
        labelOccurrences.set(item.label, occurrence + 1);
        const itemKey = occurrence === 0 ? item.label : `${item.label}-${occurrence}`;

        return (
          <DataList.Item
            key={itemKey}
            style={isVertical === false && item.align !== undefined ? { alignItems: item.align } : undefined}
          >
            <DataList.ItemLabel>{item.label}</DataList.ItemLabel>
            <DataList.ItemValue>{item.value}</DataList.ItemValue>
          </DataList.Item>
        );
      })}
    </DataList>
  );
}
