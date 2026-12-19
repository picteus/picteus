import { ReactElement, ReactNode } from "react";
import { Flex } from "@mantine/core";


type PickerOverlayPanelPropsType =
  {
    readonly isHidden?: boolean;
    readonly children: ReactNode;
  };

export default function PickerOverlayPanel({
  isHidden = false,
  children
}: PickerOverlayPanelPropsType): ReactElement
{
  return (
    <Flex
      pos="absolute"
      inset={0}
      direction="column"
      mih={0}
      miw={0}
      style={{
        overflow: "hidden",
        visibility: isHidden === true ? "hidden" : undefined,
        pointerEvents: isHidden === true ? "none" : undefined
      }}
      inert={isHidden}
      aria-hidden={isHidden || undefined}
    >
      {children}
    </Flex>
  );
}
