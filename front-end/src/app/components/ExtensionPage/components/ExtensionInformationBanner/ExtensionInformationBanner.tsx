import { ReactElement } from "react";
import { Box, Flex, Paper, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";

import { ExtensionInformation } from "@picteus/ws-client";

import Common from "../../../Common/Common.ts";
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
    <Paper
      withBorder
      radius="md"
      p="md"
      bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-6))"
    >
      <Flex justify="space-between" align="flex-start" gap="xs" wrap="nowrap">
        <Box c="dimmed" mt={2} flex="0 0 auto">
          <IconInfoCircle size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
        </Box>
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
            options={{ mode: "relative", withSeconds: true, firstCharacterCase: "lower" }}
            withIcon
          />
        </Text>
      </Flex>
    </Paper>
  );
}
