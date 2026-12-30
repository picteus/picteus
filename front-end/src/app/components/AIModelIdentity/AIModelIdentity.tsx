import { type MouseEvent, type ReactElement, type ReactNode } from "react";
import { Box, Flex, Group, Stack, Text } from "@mantine/core";

import { type Extension, type MarketplaceExtension } from "@picteus/ws-client";

import CopyText from "../CopyText/CopyText.tsx";
import ExtensionIcon from "../ExtensionIcon/ExtensionIcon.tsx";


const AI_MODEL_IDENTITY_SIZES =
  {
    sm:
      {
        iconSize: "xs" as const,
        gap: "xs" as const,
        nameSize: "sm" as const,
        nameWeight: 500
      },
    md:
      {
        iconSize: "lg" as const,
        gap: "sm" as const,
        nameSize: "sm" as const,
        nameWeight: 600
      }
  } as const;

type AIModelIdentitySizeType = keyof typeof AI_MODEL_IDENTITY_SIZES;

type AIModelIdentityModelType =
  {
    readonly name: string;
    readonly technicalId?: string;
    readonly extensionId?: string;
    readonly comment?: string;
  };

type AIModelIdentityPropsType =
  {
    readonly model: AIModelIdentityModelType;
    readonly extension?: Extension | MarketplaceExtension;
    readonly size?: AIModelIdentitySizeType;
    readonly withExtensionIcon?: boolean;
    readonly withTechnicalId?: boolean;
    readonly withComment?: boolean;
    readonly badges?: ReactNode;
    readonly subtitle?: ReactNode;
  };

export default function AIModelIdentity({
  model,
  extension,
  size = "md",
  withExtensionIcon = true,
  withTechnicalId = false,
  withComment = false,
  badges,
  subtitle
}: AIModelIdentityPropsType): ReactElement
{
  const preset = AI_MODEL_IDENTITY_SIZES[size];
  const extensionSource = extension ?? model.extensionId;
  const shouldShowExtensionIcon = withExtensionIcon === true && extensionSource !== undefined;
  const trimmedComment = model.comment?.trim();
  const shouldShowComment = withComment === true && trimmedComment !== undefined && trimmedComment.length > 0;
  const trimmedTechnicalId = model.technicalId?.trim();
  const shouldShowTechnicalId = withTechnicalId === true
    && trimmedTechnicalId !== undefined
    && trimmedTechnicalId.length > 0;

  const nameRow = badges !== undefined ? (
    <Group
      gap="xs"
      align="center"
      wrap={size === "sm" ? "nowrap" : "wrap"}
      miw={0}
    >
      <Text size={preset.nameSize} fw={preset.nameWeight} truncate="end">
        {model.name}
      </Text>
      {badges}
    </Group>
  ) : (
    <Text size={preset.nameSize} fw={preset.nameWeight} truncate="end">
      {model.name}
    </Text>
  );

  const hasSecondaryContent = shouldShowComment === true
    || shouldShowTechnicalId === true
    || subtitle !== undefined;

  const content = hasSecondaryContent === true ? (
    <Stack gap={2} miw={0} flex={1}>
      {nameRow}
      {shouldShowComment === true && (
        <Text size="xs" c="dimmed" lineClamp={2}>
          {trimmedComment}
        </Text>
      )}
      {shouldShowTechnicalId === true && (
        <Box
          miw={0}
          maw="100%"
          onClick={(event: MouseEvent<HTMLDivElement>) => event.stopPropagation()}
        >
          <CopyText value={trimmedTechnicalId} inline={true}>
            <Text size="xs" c="dimmed" truncate="end">
              {trimmedTechnicalId}
            </Text>
          </CopyText>
        </Box>
      )}
      {subtitle}
    </Stack>
  ) : (
    <Box miw={0} flex={1}>
      {nameRow}
    </Box>
  );

  if (shouldShowExtensionIcon === false)
  {
    return content;
  }

  return (
    <Flex align="center" gap={preset.gap} wrap="nowrap" miw={0} flex={1}>
      <ExtensionIcon idOrExtension={extensionSource} size={preset.iconSize}/>
      {content}
    </Flex>
  );
}
