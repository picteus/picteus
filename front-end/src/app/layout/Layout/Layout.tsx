import { type ReactElement, type ReactNode } from "react";

import { Sidebar, TitleBarPortal } from "app/layout";
import {
  BottomBar,
  IntentCenter,
  Modals,
  NotificationCenter,
  Notifications,
  SelectedImagesHover,
  UniversalActionCenter
} from "./components";

import style from "./Layout.module.scss";


interface LayoutPropsType
{
  readonly children: ReactNode;
}

export default function Layout({ children }: LayoutPropsType): ReactElement
{
  return (
    <>
      <Modals/>
      <IntentCenter/>
      <NotificationCenter/>
      <UniversalActionCenter/>
      <TitleBarPortal slot="right">
        <SelectedImagesHover/>
        <Notifications/>
      </TitleBarPortal>
      <div className={style.mainContainer}>
        <Sidebar/>
        <div id="content-wrapper" className={style.contentWrapper}>
          <div className={style.mainContent} data-floating-boundary>{children}</div>
          <BottomBar/>
        </div>
      </div>
    </>
  );
}
