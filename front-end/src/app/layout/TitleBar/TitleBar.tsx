import { type ReactElement, type ReactNode, useCallback } from "react";
import { Box, Group } from "@mantine/core";

import { useTitleBarContext } from "app/context";
import { UniversalActionCenterAccessor } from "./components";
import style from "./TitleBar.module.scss";


interface TitleBarPropsType
{
  readonly children?: ReactNode;
}

export default function TitleBar({ children }: TitleBarPropsType): ReactElement
{
  const { setTitleBarElement, setTitleBarRightElement } = useTitleBarContext();

  const handleLeftRef = useCallback((element: HTMLDivElement | null) =>
    {
      setTitleBarElement(element);
    },
    [ setTitleBarElement ]
  );

  const handleRightRef = useCallback((element: HTMLDivElement | null) =>
    {
      setTitleBarRightElement(element);
    },
    [ setTitleBarRightElement ]
  );

  return (
    <Box className={style.titleBar}>
      <Group
        className={style.content}
        justify="space-between"
        align="center"
        gap="xs"
        wrap="nowrap"
        w="100%"
        h="100%"
      >
        <Group
          ref={handleLeftRef}
          flex={1}
          miw={0}
          h="100%"
          align="center"
          wrap="nowrap"
          className={style.leftSlot}
        >
          {children}
        </Group>
        <Group justify="center" align="center" miw={0} className={style.centerSlot} data-no-drag>
          <UniversalActionCenterAccessor/>
        </Group>
        <Group
          ref={handleRightRef}
          flex={1}
          miw={0}
          h="100%"
          justify="flex-end"
          align="center"
          gap={6}
          wrap="nowrap"
          data-no-drag
        />
      </Group>
    </Box>
  );
}
