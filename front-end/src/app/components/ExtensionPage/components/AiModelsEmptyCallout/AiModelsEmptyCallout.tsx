import { ReactElement, ReactNode } from "react";
import { Box, Button, Group, Loader as MantineLoader, Paper, Stack, Text, Title, Tooltip } from "@mantine/core";
import { IconRefresh } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import Common from "../../../Common/Common.ts";


type AiModelsEmptyCalloutPropsType =
  {
    readonly title: string;
    readonly description: string;
    readonly actionLabel?: string;
    readonly onAction?: () => void;
    readonly actions?: ReactNode;
    readonly errorAlert?: ReactNode;
  };

export default function AiModelsEmptyCallout({
  title,
  description,
  actionLabel,
  onAction,
  actions,
  errorAlert
}: AiModelsEmptyCalloutPropsType): ReactElement
{
  return (
    <Box p="md" flex={1}>
      <Stack gap="md" maw={760} w="100%">
        {errorAlert}
        <Paper p="xl" radius="md" bg="var(--mantine-color-default-hover)" w="100%">
          <Stack align="flex-start" gap="xs">
            <Title order={4} fw={500}>
              {title}
            </Title>
            <Text size="sm" c="dimmed" maw={700}>
              {description}
            </Text>
            {(actions !== undefined || (actionLabel !== undefined && onAction !== undefined)) && (
              <Group gap="sm" mt="xs">
                {actionLabel !== undefined && onAction !== undefined && (
                  <Button onClick={onAction}>
                    {actionLabel}
                  </Button>
                )}
                {actions}
              </Group>
            )}
          </Stack>
        </Paper>
      </Stack>
    </Box>
  );
}

type RefreshAiModelsButtonPropsType =
  {
    readonly variant: "filled" | "light" | "default";
    readonly size: "xs" | "sm";
    readonly isRefreshing: boolean;
    readonly isDisabled: boolean;
    readonly disabledTooltip: string | undefined;
    readonly onClick: () => void;
  };

export function RefreshAiModelsButton({
  variant,
  size,
  isRefreshing,
  isDisabled,
  disabledTooltip,
  onClick
}: RefreshAiModelsButtonPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const button = (
    <Button
      size={size}
      variant={variant}
      leftSection={isRefreshing === true ? (
        <MantineLoader size={Common.IconXSmallSize}/>
      ) : (
        <IconRefresh size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      )}
      disabled={isDisabled}
      onClick={onClick}
    >
      {t("button.refresh")}
    </Button>
  );

  if (disabledTooltip !== undefined && isRefreshing === false)
  {
    return (
      <Tooltip label={disabledTooltip} withArrow>
        <Box component="span" display="inline-flex">{button}</Box>
      </Tooltip>
    );
  }

  return button;
}
