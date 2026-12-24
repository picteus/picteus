import { ReactElement, useState } from "react";
import { Badge, Box, Collapse, Flex, Group, Paper, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconAlertCircle, IconAlertTriangle, IconBulb, IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { DiagnosticConcern, DiagnosticSeverity, ExtensionDiagnostic } from "@picteus/ws-client";

import Common from "../../../Common/Common.ts";
import ExpandableContent from "../../../ExpandableContent/ExpandableContent.tsx";
import FormatedDate from "../../../FormatedDate/FormatedDate.tsx";
import Markdown from "../../../Markdown/Markdown.tsx";


export type DiagnosticSurfaceVisualsType =
  {
    readonly accentColor: "red" | "orange";
    readonly accentTextColor: string;
    readonly surfaceBg: string;
    readonly surfaceBorder: string;
  };

export function getDiagnosticSurfaceVisuals(severity: DiagnosticSeverity | undefined): DiagnosticSurfaceVisualsType
{
  const accentColor = severity === DiagnosticSeverity.Error ? "red" : "orange";
  return {
    accentColor,
    accentTextColor: `var(--mantine-color-${accentColor}-light-color)`,
    surfaceBg: `var(--mantine-color-${accentColor}-light)`,
    surfaceBorder: `1px solid light-dark(var(--mantine-color-${accentColor}-2), var(--mantine-color-${accentColor}-8))`
  };
}

type DiagnosticSeverityIconPropsType =
  {
    readonly severity: DiagnosticSeverity | undefined;
  };

export function DiagnosticSeverityIcon({ severity }: DiagnosticSeverityIconPropsType): ReactElement
{
  const { accentTextColor } = getDiagnosticSurfaceVisuals(severity);
  return (
    <Box display="inline-flex" c={accentTextColor} flex="0 0 auto">
      {severity === DiagnosticSeverity.Error ? (
        <IconAlertCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
      ) : (
        <IconAlertTriangle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
      )}
    </Box>
  );
}

type DiagnosticConcernBadgePropsType =
  {
    readonly concern: DiagnosticConcern;
    readonly severity: DiagnosticSeverity | undefined;
  };

export function DiagnosticConcernBadge({ concern, severity }: DiagnosticConcernBadgePropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { accentTextColor } = getDiagnosticSurfaceVisuals(severity);

  return (
    <Badge
      bg="var(--mantine-color-body)"
      c={accentTextColor}
      size="xs"
      radius="sm"
      fw={500}
      tt="none"
      flex="0 0 auto"
    >
      {t(`extension.diagnosticConcerns.${concern}`)}
    </Badge>
  );
}

type DiagnosticBannerItemPropsType =
  {
    readonly diagnostic: ExtensionDiagnostic;
    readonly isDefaultExpanded: boolean;
  };

function DiagnosticBannerItem({ diagnostic, isDefaultExpanded }: DiagnosticBannerItemPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ isExpanded, setIsExpanded ] = useState<boolean>(isDefaultExpanded);

  const { accentTextColor, surfaceBg, surfaceBorder } = getDiagnosticSurfaceVisuals(diagnostic.severity);
  const explanation = diagnostic.explanation?.trim();
  const hasExplanation = explanation !== undefined && explanation.length > 0;
  const hasAction = diagnostic.action !== undefined && diagnostic.action.trim().length > 0;
  const hasBody = hasExplanation === true || hasAction === true;

  const headerContent = (
    <Flex justify="space-between" align="center" gap="sm" wrap="wrap" w="100%">
      <Group gap="xs" align="center" wrap="wrap" miw={0} flex={1}>
        <DiagnosticSeverityIcon severity={diagnostic.severity}/>
        <Text
          size="sm"
          fw={600}
          c={accentTextColor}
          style={{ overflowWrap: "anywhere" }}
        >
          {diagnostic.title}
        </Text>
        <DiagnosticConcernBadge concern={diagnostic.concern} severity={diagnostic.severity}/>
      </Group>
      <Group gap="xs" align="center" wrap="nowrap" flex="0 0 auto">
        <Text size="xs" c="dimmed" flex="0 0 auto">
          <FormatedDate
            timestamp={diagnostic.updateDate}
            options={{ mode: "relative", withSeconds: true, firstCharacterCase: "lower" }}
            withIcon
          />
        </Text>
        {hasBody === true && (
          <Box display="inline-flex" c="dimmed" flex="0 0 auto">
            {isExpanded === true ? (
              <IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
            ) : (
              <IconChevronRight size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
            )}
          </Box>
        )}
      </Group>
    </Flex>
  );

  return (
    <Paper
      radius="md"
      px="md"
      py="xs"
      bg={surfaceBg}
      bd={surfaceBorder}
    >
      {hasBody === true ? (
        <UnstyledButton
          w="100%"
          display="block"
          onClick={() => setIsExpanded(previous => !previous)}
        >
          {headerContent}
        </UnstyledButton>
      ) : (
        headerContent
      )}

      {hasBody === true && (
        <Collapse expanded={isExpanded}>
          <Stack gap={6} pt={8}>
            {hasExplanation === true && (
              <ExpandableContent maxHeight={120}>
                <Markdown content={explanation} size="sm"/>
              </ExpandableContent>
            )}

            {hasAction === true && (
              <Flex align="flex-start" gap={6} mt={2}>
                <Box
                  display="inline-flex"
                  pt={2}
                  c={accentTextColor}
                  flex="0 0 auto"
                >
                  <IconBulb size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                </Box>
                <Text size="sm" style={{ overflowWrap: "anywhere" }}>
                  <Text span fw={600}>
                    {t("extensionPage.reportStrip.diagnosticActionLabel")}
                  </Text>
                  {" "}
                  {diagnostic.action}
                </Text>
              </Flex>
            )}
          </Stack>
        </Collapse>
      )}
    </Paper>
  );
}

type ExtensionDiagnosticsBannerPropsType =
  {
    readonly diagnostics: readonly ExtensionDiagnostic[];
  };

export default function ExtensionDiagnosticsBanner({
  diagnostics
}: ExtensionDiagnosticsBannerPropsType): ReactElement | null
{
  if (diagnostics.length === 0)
  {
    return null;
  }

  return (
    <Stack gap="xs">
      {diagnostics.map((diagnostic, index) => (
        <DiagnosticBannerItem
          key={`${diagnostic.origin}-${diagnostic.key ?? `${diagnostic.concern}-${diagnostic.title}-${diagnostic.creationDate}-${index}`}`}
          diagnostic={diagnostic}
          isDefaultExpanded={index === 0}
        />
      ))}
    </Stack>
  );
}
