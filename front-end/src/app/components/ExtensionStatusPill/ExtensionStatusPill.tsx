import { ReactElement, useMemo } from "react";
import { Badge, Box, Flex, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { DiagnosticSeverity, ExtensionDiagnostic } from "@picteus/ws-client";

import { ExtensionDerivedStatusType, ExtensionsService } from "app/services";
import StatusPill from "../StatusPill/StatusPill.tsx";


const MAX_TOOLTIP_DIAGNOSTIC_TITLES = 5;

export const EXTENSION_STATUS_COLORS: Record<ExtensionDerivedStatusType, string> = {
  running: "green",
  starting: "blue",
  paused: "gray",
  error: "red",
  notInstalled: "gray",
  installing: "blue",
  updating: "blue"
};

type ExtensionStatusPillPropsType = {
  readonly status: ExtensionDerivedStatusType;
  readonly diagnostics?: readonly ExtensionDiagnostic[];
  readonly availableUpdateVersion: string | undefined;
  readonly onUpdateClick: (() => void) | undefined;
};

export default function ExtensionStatusPill({
  status,
  diagnostics,
  availableUpdateVersion,
  onUpdateClick
}: ExtensionStatusPillPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const color = EXTENSION_STATUS_COLORS[status];
  const isBusy = status === "installing" || status === "updating";
  const shouldShowUpdatePill = availableUpdateVersion !== undefined && status !== "updating" && status !== "installing";

  const diagnosticsSummary = useMemo(
    () => ExtensionsService.summarizeExtensionDiagnostics(diagnostics),
    [ diagnostics ]
  );

  const diagnosticPillLabel = useMemo<string | undefined>(() =>
  {
    if (diagnosticsSummary.totalCount === 0)
    {
      return undefined;
    }
    if (diagnosticsSummary.errorCount > 0 && diagnosticsSummary.warningCount > 0)
    {
      return t("extension.diagnostics.mixedCount", {
        errors: t("extension.diagnostics.errorCount", { count: diagnosticsSummary.errorCount }),
        warnings: t("extension.diagnostics.warningCount", { count: diagnosticsSummary.warningCount })
      });
    }
    if (diagnosticsSummary.errorCount > 0)
    {
      return t("extension.diagnostics.errorCount", { count: diagnosticsSummary.errorCount });
    }
    return t("extension.diagnostics.warningCount", { count: diagnosticsSummary.warningCount });
  }, [ diagnosticsSummary.errorCount, diagnosticsSummary.totalCount, diagnosticsSummary.warningCount, t ]);

  const diagnosticColor = diagnosticsSummary.highestSeverity === DiagnosticSeverity.Error ? "red" : "orange";
  const tooltipDiagnostics = diagnosticsSummary.sortedDiagnostics.slice(0, MAX_TOOLTIP_DIAGNOSTIC_TITLES);
  const remainingTooltipCount = Math.max(0, diagnosticsSummary.totalCount - MAX_TOOLTIP_DIAGNOSTIC_TITLES);

  return (
    <Flex align="center" gap={6} wrap="wrap">
      <StatusPill
        label={t(`extension.status.${status}`)}
        color={color}
        isLoading={isBusy}
      />
      {diagnosticPillLabel !== undefined && (
        <Tooltip
          multiline
          maw={320}
          label={
            <Stack gap={2}>
              {tooltipDiagnostics.map((diagnostic, index) => (
                <Text
                  key={diagnostic.key ?? `${diagnostic.concern}-${diagnostic.title}-${diagnostic.creationDate}-${index}`}
                  size="xs"
                >
                  {diagnostic.title}
                </Text>
              ))}
              {remainingTooltipCount > 0 && (
                <Text size="xs" opacity={0.8}>
                  {t("extension.diagnostics.moreCount", { count: remainingTooltipCount })}
                </Text>
              )}
            </Stack>
          }
        >
          <Box component="span" display="inline-flex">
            <StatusPill
              label={diagnosticPillLabel}
              color={diagnosticColor}
            />
          </Box>
        </Tooltip>
      )}
      {shouldShowUpdatePill === true && (
        onUpdateClick !== undefined ? (
          <UnstyledButton
            onClick={event =>
            {
              event.stopPropagation();
              onUpdateClick();
            }}
            display="inline-flex"
          >
            <Badge
              color="blue"
              variant="light"
              size="sm"
              leftSection={<IconArrowUp size={12} stroke={2}/>}
              style={{ cursor: "pointer" }}
            >
              {t("extension.updatePill", { version: availableUpdateVersion })}
            </Badge>
          </UnstyledButton>
        ) : (
          <Badge
            color="blue"
            variant="light"
            size="sm"
            leftSection={<IconArrowUp size={12} stroke={2}/>}
          >
            {t("extension.updatePill", { version: availableUpdateVersion })}
          </Badge>
        )
      )}
    </Flex>
  );
}
