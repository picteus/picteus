import { type ReactElement } from "react";
import { Stack, Title } from "@mantine/core";

import { type Extension, type Manifest, type MarketplaceExtension } from "@picteus/ws-client";

import ExtensionIdentity from "../ExtensionIdentity/ExtensionIdentity.tsx";


type ExtensionModalTitlePropsType = {
  readonly extension: Extension | MarketplaceExtension | Manifest;
  readonly title: string;
};

export default function ExtensionModalTitle({
  extension,
  title
}: ExtensionModalTitlePropsType): ReactElement
{
  return (
    <Stack gap="xs" w="100%" miw={0}>
      <Title order={3}>{title}</Title>
      <ExtensionIdentity extension={extension}/>
    </Stack>
  );
}
