import { ReactElement, ReactNode } from "react";
import { Box, Flex, LoadingOverlay } from "@mantine/core";


type LoadingViewPropsType = {
  readonly visible: boolean;
  readonly isFullHeight?: boolean;
  readonly children?: ReactNode;
};

export default function LoadingView({
  visible,
  isFullHeight = false,
  children
}: LoadingViewPropsType): ReactElement
{
  const overlay = (
    <LoadingOverlay
      visible={visible}
      zIndex={2}
      overlayProps={{ radius: "sm", blur: 2 }}
    />
  );

  if (isFullHeight === true)
  {
    return (
      <Flex direction="column" pos="relative" flex={1} mih={visible === true ? 240 : 0}>
        {overlay}
        {children}
      </Flex>
    );
  }

  return (
    <Box pos="relative" mih={visible === true ? 240 : undefined}>
      {overlay}
      {children}
    </Box>
  );
}
