import React, { ReactElement, useRef, useState } from "react";
import { ActionIcon, Indicator, Popover } from "@mantine/core";

import { useImagesSelectedContext } from "app/context";
import { useEscapeKey } from "app/hooks";
import { Common, EntityIcons } from "app/components";
import { SelectedImages } from "..";


export default function SelectedImagesHover(): ReactElement
{
  const { selectedImages } = useImagesSelectedContext();
  const [ isOpened, setIsOpened ] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const ImageIcon = EntityIcons.image;

  useEscapeKey(dropdownRef, () => setIsOpened(false), isOpened);

  return (<Popover
    opened={isOpened}
    onChange={setIsOpened}
    closeOnEscape={false}
    withinPortal={true}
    position="left"
    shadow="lg"
    withArrow
    arrowSize={Common.ArrowSize}
    offset={Common.RightSideBarOffset}
  >
    <Popover.Target>
      <Indicator
        inline
        color="orange"
        label={selectedImages.length}
        size={16}
        disabled={selectedImages.length === 0}
        onClick={() => setIsOpened(previous => !previous)}
      >
        <ActionIcon variant="outline" size="md">
          <ImageIcon stroke={Common.IconStrokeSize}/>
        </ActionIcon>
      </Indicator>
    </Popover.Target>
    <Popover.Dropdown ref={dropdownRef}>
      <SelectedImages onProcessing={() =>
      {
      }}/>
    </Popover.Dropdown>
  </Popover>);
}
