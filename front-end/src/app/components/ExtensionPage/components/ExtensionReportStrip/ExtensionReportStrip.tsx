import { ReactElement, useEffect, useMemo, useState } from "react";
import { Box, Button, Flex, Group, Loader, Paper, Popover, ScrollArea, Stack, Text } from "@mantine/core";
import { IconChevronDown, IconChevronUp, IconCircleCheck, IconInfoCircle } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Extension, ExtensionReport, ExtensionState } from "@picteus/ws-client";

import { extractMarkdownPlainTextPreview } from "utils";
import { ExtensionDiagnosticsSummaryType, ExtensionsService } from "app/services";
import ActionLink from "../../../ActionLink/ActionLink.tsx";
import Common from "../../../Common/Common.ts";
import FormatedDate from "../../../FormatedDate/FormatedDate.tsx";
import ExtensionDiagnosticsBanner, {
  DiagnosticConcernBadge,
  DiagnosticSeverityIcon,
  getDiagnosticSurfaceVisuals
} from "../ExtensionDiagnosticsBanner/ExtensionDiagnosticsBanner.tsx";
import ExtensionInformationBanner from "../ExtensionInformationBanner/ExtensionInformationBanner.tsx";


const HEALTHY_TEXT_COLOR = "light-dark(var(--mantine-color-green-8), var(--mantine-color-green-4))";

type ReportStripSummaryPropsType =
  {
    readonly isPaused: boolean;
    readonly isAssessing: boolean;
    readonly report: ExtensionReport | undefined;
    readonly diagnosticsSummary: ExtensionDiagnosticsSummaryType;
    readonly informationPreview: string;
    readonly hasDiagnostics: boolean;
    readonly hasInformation: boolean;
  };

function ReportStripSummary({
  isPaused,
  isAssessing,
  report,
  diagnosticsSummary,
  informationPreview,
  hasDiagnostics,
  hasInformation
}: ReportStripSummaryPropsType): ReactElement | null
{
  const [ t ] = useTranslation();

  if (isPaused === true)
  {
    return (
      <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap">
        <Box display="inline-flex" c="dimmed" flex="0 0 auto">
          <IconInfoCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
        </Box>
        <Text size="sm" c="dimmed" truncate="end">
          {t("extensionPage.reportStrip.pausedPrompt")}
        </Text>
      </Flex>
    );
  }

  const contentOpacity = isAssessing === true ? 0.55 : 1;
  const primaryDiagnostic = diagnosticsSummary.sortedDiagnostics[0];
  const diagnosticsSummaryLabel = ExtensionsService.formatDiagnosticsSummary(diagnosticsSummary, t);
  const remainingDiagnosticsCount = Math.max(0, diagnosticsSummary.totalCount - 1);
  const diagnosticVisuals = getDiagnosticSurfaceVisuals(diagnosticsSummary.highestSeverity);

  if (hasDiagnostics === true && primaryDiagnostic !== undefined && diagnosticsSummaryLabel !== undefined)
  {
    return (
      <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap" opacity={contentOpacity}>
        {isAssessing === false && (
          <DiagnosticSeverityIcon severity={diagnosticsSummary.highestSeverity}/>
        )}
        <Text size="sm" fw={600} c={diagnosticVisuals.accentTextColor} flex="0 0 auto">
          {diagnosticsSummaryLabel}
        </Text>
        <Text size="sm" c="dimmed" flex="0 0 auto">
          {Common.DotSymbol}
        </Text>
        <Text size="sm" truncate="end" miw={0}>
          {primaryDiagnostic.title}
        </Text>
        <DiagnosticConcernBadge
          concern={primaryDiagnostic.concern}
          severity={diagnosticsSummary.highestSeverity}
        />
        {remainingDiagnosticsCount > 0 && (
          <Text size="xs" c="dimmed" flex="0 0 auto">
            {t("extension.diagnostics.moreCount", { count: remainingDiagnosticsCount })}
          </Text>
        )}
      </Flex>
    );
  }

  if (hasInformation === true)
  {
    return (
      <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap" opacity={contentOpacity}>
        {isAssessing === false && (
          <Box display="inline-flex" c="dimmed" flex="0 0 auto">
            <IconInfoCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
          </Box>
        )}
        <Text size="sm" fw={600} flex="0 0 auto">
          {t("extensionPage.reportStrip.messageCount", { count: 1 })}
        </Text>
        <Text size="sm" c="dimmed" flex="0 0 auto">
          {Common.DotSymbol}
        </Text>
        <Text size="sm" truncate="end" miw={0}>
          {informationPreview}
        </Text>
      </Flex>
    );
  }

  if (report !== undefined)
  {
    return (
      <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap" opacity={contentOpacity}>
        {isAssessing === false && (
          <Box display="inline-flex" c={HEALTHY_TEXT_COLOR} flex="0 0 auto">
            <IconCircleCheck size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
          </Box>
        )}
        <Text size="sm" fw={600} c={HEALTHY_TEXT_COLOR} truncate="end">
          {t("extensionPage.reportStrip.noProblemsFound")}
        </Text>
      </Flex>
    );
  }

  if (isAssessing === true)
  {
    return null;
  }

  return (
    <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap">
      <Box display="inline-flex" c="dimmed" flex="0 0 auto">
        <IconInfoCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
      </Box>
      <Text size="sm" c="dimmed" truncate="end">
        {t("extensionPage.reportStrip.notAssessedYet")}
      </Text>
    </Flex>
  );
}

type ExtensionReportStripPropsType =
  {
    readonly extension: Extension;
    readonly report: ExtensionReport | undefined;
    readonly isAssessing: boolean;
    readonly canAssess: boolean;
    readonly onAssess: (extension: Extension) => void;
    readonly onViewActivity: () => void;
  };

export default function ExtensionReportStrip({
  extension,
  report,
  isAssessing,
  canAssess,
  onAssess,
  onViewActivity
}: ExtensionReportStripPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ isDetailsOpen, setIsDetailsOpen ] = useState<boolean>(false);

  const diagnosticsSummary = useMemo(
    () => ExtensionsService.summarizeExtensionDiagnostics(report?.diagnostics),
    [ report?.diagnostics ]
  );

  const information = report?.information;
  const informationPreview = useMemo(
    () => (information !== undefined ? extractMarkdownPlainTextPreview(information.content) : ""),
    [ information ]
  );

  const isPaused = extension.state === ExtensionState.Paused;
  const hasDiagnostics = isPaused === false && diagnosticsSummary.totalCount > 0;
  const hasInformation = isPaused === false && information !== undefined && information.content.trim().length > 0;
  const hasDetails = hasDiagnostics === true || hasInformation === true;

  useEffect(() =>
  {
    setIsDetailsOpen(false);
  }, [ extension.manifest.id ]);

  useEffect(() =>
  {
    if (hasDetails === false && isDetailsOpen === true)
    {
      setIsDetailsOpen(false);
    }
  }, [ hasDetails, isDetailsOpen ]);

  const diagnosticVisuals = getDiagnosticSurfaceVisuals(diagnosticsSummary.highestSeverity);
  const surfaceProps = hasDiagnostics === true
    ? {
      bg: diagnosticVisuals.surfaceBg,
      bd: diagnosticVisuals.surfaceBorder
    }
    : {
      withBorder: true,
      bg: "var(--mantine-color-body)"
    };

  return (
    <Popover
      opened={isDetailsOpen === true && hasDetails === true}
      onChange={setIsDetailsOpen}
      width="target"
      position="bottom"
      offset={6}
      shadow="md"
      radius="md"
      closeOnEscape
      closeOnClickOutside
    >
      <Popover.Target>
        <Paper radius="md" px="md" py={8} {...surfaceProps}>
          <Flex align="center" justify="space-between" gap="md" wrap="nowrap" miw={0}>
            <Flex align="center" gap="xs" miw={0} flex={1} wrap="nowrap">
              {isPaused === false && isAssessing === true && (
                <>
                  <Loader size={14} color="blue" flex="0 0 auto"/>
                  <Text size="sm" c="dimmed" flex="0 0 auto">
                    {t("extensionPage.reportStrip.assessing")}
                  </Text>
                </>
              )}
              <ReportStripSummary
                isPaused={isPaused}
                isAssessing={isAssessing}
                report={report}
                diagnosticsSummary={diagnosticsSummary}
                informationPreview={informationPreview}
                hasDiagnostics={hasDiagnostics}
                hasInformation={hasInformation}
              />
            </Flex>

            <Group gap="sm" align="center" wrap="nowrap" flex="0 0 auto">
              {isPaused === false && isAssessing === false && report !== undefined && (
                <Text size="xs" c="dimmed" flex="0 0 auto">
                  {t("extensionPage.reportStrip.lastAssessed")}
                  {" "}
                  <FormatedDate
                    timestamp={report.date}
                    options={{ mode: "relative", firstCharacterCase: "lower" }}
                  />
                </Text>
              )}
              <Button
                variant="default"
                size="xs"
                disabled={isAssessing === true || canAssess === false}
                onClick={() => onAssess(extension)}
              >
                {t("button.assess")}
              </Button>
              {hasDetails === true && (
                <ActionLink
                  size="xs"
                  onClick={() => setIsDetailsOpen(previous => !previous)}
                  rightSection={isDetailsOpen === true ? (
                    <IconChevronUp size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                  ) : (
                    <IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                  )}
                >
                  {t("field.details")}
                </ActionLink>
              )}
            </Group>
          </Flex>
        </Paper>
      </Popover.Target>

      <Popover.Dropdown p="sm">
        <ScrollArea.Autosize mah="60vh" type="auto">
          <Stack gap="xs">
            {hasDiagnostics === true && (
              <ExtensionDiagnosticsBanner diagnostics={diagnosticsSummary.sortedDiagnostics}/>
            )}
            {hasInformation === true && information !== undefined && (
              <ExtensionInformationBanner information={information}/>
            )}
            <Group gap={6} pt={2}>
              <Text size="xs" c="dimmed">
                {t("extensionPage.reportStrip.activityHint")}
              </Text>
              <ActionLink
                size="xs"
                onClick={() =>
                {
                  setIsDetailsOpen(false);
                  onViewActivity();
                }}
              >
                {t("extensionPage.reportStrip.viewInActivity")}
              </ActionLink>
            </Group>
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
