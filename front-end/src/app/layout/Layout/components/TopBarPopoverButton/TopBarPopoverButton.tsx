import { type ReactElement, type ReactNode, useRef } from "react";
import { ActionIcon, Indicator, Popover } from "@mantine/core";

import { useEscapeKey } from "app/hooks";
import { Common } from "app/components";


interface TopBarPopoverButtonPropsType
{
  readonly opened: boolean;
  readonly onChange: (opened: boolean) => void;
  readonly badgeCount: number;
  readonly processing?: boolean;
  readonly actionIconClassName?: string;
  readonly width?: number;
  readonly icon: ReactNode;
  readonly children: ReactNode;
}

export default function TopBarPopoverButton({
  opened,
  onChange,
  badgeCount,
  processing = false,
  actionIconClassName,
  width,
  icon,
  children
}: TopBarPopoverButtonPropsType): ReactElement
{
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEscapeKey(dropdownRef, () => onChange(false), opened);

  return (
    <Popover
      opened={opened}
      onChange={onChange}
      closeOnEscape={false}
      withinPortal={true}
      position="bottom-end"
      shadow="lg"
      withArrow
      arrowSize={Common.ArrowSize}
      offset={8}
      width={width}
    >
      <Popover.Target>
        <Indicator
          inline
          offset={3}
          color="orange"
          label={badgeCount}
          size={Common.IconXSmallSize}
          processing={processing}
          disabled={badgeCount === 0}
          onClick={() => onChange(opened === false)}
        >
          <ActionIcon
            variant="subtle"
            color="gray"
            size={28}
            radius="sm"
            className={actionIconClassName}
          >
            {icon}
          </ActionIcon>
        </Indicator>
      </Popover.Target>
      <Popover.Dropdown ref={dropdownRef}>
        {children}
      </Popover.Dropdown>
    </Popover>
  );
}
