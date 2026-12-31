import { type ReactElement } from "react";
import { ActionIcon, Alert, CopyButton, Flex, Text, Tooltip } from "@mantine/core";
import { IconAlertCircle, IconCheck, IconCopy } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Common } from "app/components";


const COPY_TIMEOUT_MILLISECONDS = 1_200;
const COPY_ICON_SIZE = 14;
const COMPACT_MAX_WIDTH = 260;
const TOOLTIP_MAX_WIDTH = 360;

const WRAP_ANYWHERE_STYLE =
  {
    overflowWrap: "anywhere"
  } as const;

const ALERT_STYLES =
  {
    body: { minWidth: 0 },
    message: { minWidth: 0, overflow: "visible" }
  } as const;

type GenerationJobErrorPropsType = {
  readonly message: string;
  readonly variant: "card" | "compact";
};

export default function GenerationJobError({
  message,
  variant
}: GenerationJobErrorPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isCompact = variant === "compact";

  const messageWithCopy = (
    <>
      <Tooltip label={message} multiline maw={TOOLTIP_MAX_WIDTH} withArrow style={WRAP_ANYWHERE_STYLE}>
        <Text
          size="xs"
          c={isCompact === true ? "red" : undefined}
          lineClamp={isCompact === true ? 1 : 2}
          flex={1}
          miw={0}
          style={WRAP_ANYWHERE_STYLE}
        >
          {message}
        </Text>
      </Tooltip>
      <CopyButton value={message} timeout={COPY_TIMEOUT_MILLISECONDS}>
        {({ copied, copy }) => (
          <Tooltip label={t(`button.${copied === true ? "copied" : "copy"}`)} withArrow>
            <ActionIcon
              color={copied === true ? "teal" : "red"}
              variant="subtle"
              size="xs"
              flex="0 0 auto"
              onClick={event =>
              {
                event.preventDefault();
                event.stopPropagation();
                copy();
              }}
            >
              {copied === true ? (
                <IconCheck size={COPY_ICON_SIZE} stroke={Common.IconStrokeSize}/>
              ) : (
                <IconCopy size={COPY_ICON_SIZE} stroke={Common.IconStrokeSize}/>
              )}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
    </>
  );

  if (isCompact === true)
  {
    return (
      <Flex
        align="center"
        gap={6}
        px={8}
        py={4}
        maw={COMPACT_MAX_WIDTH}
        miw={0}
        bdrs="sm"
        bg="var(--mantine-color-red-light)"
        onClick={event => event.stopPropagation()}
      >
        {messageWithCopy}
      </Flex>
    );
  }

  return (
    <Alert
      color="red"
      variant="light"
      radius="sm"
      p="xs"
      icon={<IconAlertCircle size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
      styles={ALERT_STYLES}
      onClick={event => event.stopPropagation()}
    >
      <Flex align="flex-start" gap="xs" wrap="nowrap" miw={0}>
        {messageWithCopy}
      </Flex>
    </Alert>
  );
}
