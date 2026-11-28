import { ReactElement } from "react";
import { Box, Flex, Paper, Text } from "@mantine/core";

import { ExtensionInformation } from "@picteus/ws-client";

import ExpandableContent from "../../../ExpandableContent/ExpandableContent.tsx";
import FormatedDate from "../../../FormatedDate/FormatedDate.tsx";
import Markdown from "../../../Markdown/Markdown.tsx";


type ExtensionInformationBannerPropsType =
  {
    readonly information: ExtensionInformation;
  };

export default function ExtensionInformationBanner({
  information
}: ExtensionInformationBannerPropsType): ReactElement
{
  return (
    <Paper withBorder radius="md" p="md" bg="var(--mantine-color-default-hover)">
      <Flex justify="space-between" align="flex-start" gap="sm" wrap="wrap">
        <Box miw={0} flex={1}>
          <ExpandableContent
            key={information.extensionId}
            maxHeight={120}
          >
            <Markdown content={information.content} size="sm"/>
          </ExpandableContent>
        </Box>
        <Text size="xs" c="dimmed" flex="0 0 auto">
          <FormatedDate
            timestamp={information.date}
            options={{ mode: "relative", withSeconds: true, firstCharacterCase: "upper" }}
            withIcon
          />
        </Text>
      </Flex>
    </Paper>
  );
}
