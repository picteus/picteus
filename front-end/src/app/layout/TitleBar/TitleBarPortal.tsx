import { type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useTitleBarContext } from "app/context";


interface TitleBarPortalPropsType
{
  readonly children: ReactNode;
  readonly slot?: "left" | "right";
}

export default function TitleBarPortal({ children, slot = "left" }: TitleBarPortalPropsType): ReactElement | null
{
  const { titleBarElement, titleBarRightElement } = useTitleBarContext();
  const targetElement = slot === "right" ? titleBarRightElement : titleBarElement;
  if (targetElement === null)
  {
    return null;
  }

  return createPortal(children, targetElement);
}
