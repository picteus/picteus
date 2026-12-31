import { ReactElement } from "react";
import { Flex } from "@mantine/core";
import { IconGripVertical } from "@tabler/icons-react";


export const DRAGGING_ITEM_OPACITY = 0.35;
export const DIMMED_ITEM_OPACITY = 0.5;

const GRIP_ICON_SIZE = 14;

export default function DragHandle(): ReactElement
{
  return (
    <Flex c="dimmed" flex="0 0 auto" align="center">
      <IconGripVertical size={GRIP_ICON_SIZE}/>
    </Flex>
  );
}
