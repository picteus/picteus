import { type ReactElement, useState } from "react";

import { useImagesSelectedContext } from "app/context";
import { Common, EntityIcons } from "app/components";
import SelectedImages from "../SelectedImages/SelectedImages.tsx";
import TopBarPopoverButton from "../TopBarPopoverButton/TopBarPopoverButton.tsx";


export default function SelectedImagesHover(): ReactElement
{
  const { selectedImages } = useImagesSelectedContext();
  const [ isOpened, setIsOpened ] = useState<boolean>(false);
  const ImageIcon = EntityIcons.image;

  return (
    <TopBarPopoverButton
      opened={isOpened}
      onChange={setIsOpened}
      badgeCount={selectedImages.length}
      icon={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
    >
      <SelectedImages onProcessing={() =>
      {
      }}/>
    </TopBarPopoverButton>
  );
}
