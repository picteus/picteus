import { ReactElement, ReactNode, useState } from "react";
import { Spoiler } from "@mantine/core";
import { useTranslation } from "react-i18next";

import style from "./ExpandableContent.module.scss";


type ExpandableContentPropsType =
  {
    readonly children: ReactNode;
    readonly maxHeight: number;
  };

export default function ExpandableContent({
  children,
  maxHeight
}: ExpandableContentPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ isExpanded, setIsExpanded ] = useState<boolean>(false);

  return (
    <Spoiler
      maxHeight={maxHeight}
      expanded={isExpanded}
      onExpandedChange={setIsExpanded}
      showLabel={t("button.showMore")}
      hideLabel={t("button.showLess")}
      data-expanded={isExpanded === true ? "" : undefined}
      classNames={{
        root: style.root,
        content: style.content,
        control: style.control
      }}
    >
      {children}
    </Spoiler>
  );
}
