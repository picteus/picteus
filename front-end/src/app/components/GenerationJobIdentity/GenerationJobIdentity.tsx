import { type ReactElement } from "react";
import { Badge, Box, Flex, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Extension, type GenerationJob } from "@picteus/ws-client";

import { useExtensionDisplayName } from "app/hooks";
import { GenerationService } from "app/services";
import DotSeparated from "../DotSeparated/DotSeparated.tsx";
import ExtensionIcon from "../ExtensionIcon/ExtensionIcon.tsx";
import FormatedDate from "../FormatedDate/FormatedDate.tsx";
import GenerationStatusPill from "../GenerationStatusPill/GenerationStatusPill.tsx";


type GenerationJobIdentityPropsType =
  {
    readonly job: GenerationJob;
    readonly extension?: Extension;
    readonly extensionName?: string;
    readonly size?: "sm" | "md";
    readonly withModality?: boolean;
    readonly withDate?: boolean;
    readonly withPrompt?: boolean;
    readonly withStatus?: boolean;
  };

export default function GenerationJobIdentity({
  job,
  extension,
  extensionName,
  size = "md",
  withModality = false,
  withDate = false,
  withPrompt = false,
  withStatus = false
}: GenerationJobIdentityPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const fallbackExtensionName = useExtensionDisplayName(extensionName === undefined ? job.extensionId : undefined);
  const resolvedExtensionName = extensionName ?? fallbackExtensionName ?? job.extensionId;
  const trimmedPrompt = job.prompt?.trim();
  const isCompact = size === "sm";

  return (
    <Flex
      align="center"
      justify="space-between"
      gap={isCompact === true ? "xs" : "sm"}
      wrap="nowrap"
      miw={0}
      flex={1}
    >
      <Flex
        align="center"
        gap={isCompact === true ? "xs" : "sm"}
        wrap="nowrap"
        miw={0}
        flex={1}
      >
        <ExtensionIcon
          idOrExtension={extension ?? job.extensionId}
          size={isCompact === true ? "sm" : "lg"}
        />
        <Box miw={0} flex={1}>
          <Flex align="center" gap="xs" wrap="nowrap" miw={0}>
            <Text size={isCompact === true ? "xs" : "sm"} fw={isCompact === true ? 500 : 600} truncate="end">
              {job.aiModelName}
            </Text>
            {withModality === true && (
              <Badge variant="light" color="gray" size="xs" flex="0 0 auto">
                {t(GenerationService.getModalityTranslationKey(job.modality))}
              </Badge>
            )}
          </Flex>
          {withDate === true ? (
            <DotSeparated size="xs">
              <Text size="xs" c="dimmed" truncate="end">
                {resolvedExtensionName}
              </Text>
              <Text size="xs" c="dimmed">
                <FormatedDate timestamp={job.creationDate} options={{ mode: "relative" }}/>
              </Text>
            </DotSeparated>
          ) : (
            <Text size="xs" c="dimmed" truncate="end">
              {resolvedExtensionName}
            </Text>
          )}
          {withPrompt === true && trimmedPrompt !== undefined && trimmedPrompt.length > 0 && (
            <Text size="xs" c="dimmed" truncate="end">
              {trimmedPrompt}
            </Text>
          )}
        </Box>
      </Flex>
      {withStatus === true && (
        <Box flex="0 0 auto">
          <GenerationStatusPill status={job.status}/>
        </Box>
      )}
    </Flex>
  );
}
