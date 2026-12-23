import React, { ReactNode, useCallback } from "react";
import { Flex } from "@mantine/core";

import { Sidebar } from "app/layout";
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


export default function Layout({ children }: { children: ReactNode })
{
  const contextualComponents = useCallback(() =>
  {
    return (
      <>
        <Modals/>
        <IntentCenter/>
        <NotificationCenter/>
        <UniversalActionCenter/>
      </>
    );
  }, []);

  return (
    <>
      {contextualComponents()}
      <div className={style.mainContainer}>
        <Sidebar/>
        <div id="content-wrapper" className={style.contentWrapper}>
          <div className={style.mainContent} data-floating-boundary>{children}</div>
          <BottomBar/>
        </div>
        <div className={style.rightSidebar}>
          <Flex gap={20} direction="column">
            <Notifications/>
            <SelectedImagesHover/>
          </Flex>
        </div>
      </div>
    </>
  );
}
