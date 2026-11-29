import { ReactElement, useMemo, useState } from "react";
import { Badge, Box, Flex, Group, Paper, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconAlertTriangle, IconBulb } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { DiagnosticSeverity, ExtensionDiagnostic } from "@picteus/ws-client";

import { ExtensionsService } from "app/services";
import ActionLink from "../../../ActionLink/ActionLink.tsx";
import Common from "../../../Common/Common.ts";
import ExpandableContent from "../../../ExpandableContent/ExpandableContent.tsx";
import FormatedDate from "../../../FormatedDate/FormatedDate.tsx";
import Markdown from "../../../Markdown/Markdown.tsx";


const MAXIMUM_VISIBLE_DIAGNOSTICS = 1;

type DiagnosticBannerItemPropsType =
  {
    readonly diagnostic: ExtensionDiagnostic;
  };

function DiagnosticBannerItem({ diagnostic }: DiagnosticBannerItemPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isError = diagnostic.severity === DiagnosticSeverity.Error;
  const accentColor = isError === true ? "red" : "orange";
  const explanation = diagnostic.explanation?.trim();
  const hasExplanation = explanation !== undefined && explanation.length > 0;
  const hasAction = diagnostic.action !== undefined && diagnostic.action.trim().length > 0;

  return (
    <Paper
      radius="md"
      p="md"
      bg={`var(--mantine-color-${accentColor}-light)`}
      bd={`1px solid light-dark(var(--mantine-color-${accentColor}-2), var(--mantine-color-${accentColor}-8))`}
    >
      <Stack gap={6}>
        <Flex justify="space-between" align="flex-start" gap="sm" wrap="wrap">
          <Group gap="xs" align="center" wrap="wrap" miw={0} flex={1}>
            <Box display="inline-flex" c={`var(--mantine-color-${accentColor}-light-color)`} flex="0 0 auto">
              {isError === true ? (
                <IconAlertCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
              ) : (
                <IconAlertTriangle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>
              )}
            </Box>
            <Text
              size="sm"
              fw={600}
              c={`var(--mantine-color-${accentColor}-light-color)`}
              style={{ overflowWrap: "anywhere" }}
            >
              {diagnostic.title}
            </Text>
            <Badge
              variant="light"
              color={accentColor}
              size="xs"
              radius="sm"
              fw={500}
              tt="none"
            >
              {t(`extension.diagnosticConcerns.${diagnostic.concern}`, { defaultValue: diagnostic.concern })}
            </Badge>
          </Group>
          <Text size="xs" c="dimmed" flex="0 0 auto">
            <FormatedDate timestamp={diagnostic.updateDate}
                          options={{ mode: "relative", withSeconds: true, firstCharacterCase: "upper" }} withIcon/>
          </Text>
        </Flex>

        {hasExplanation === true && (
          <ExpandableContent maxHeight={88}>
            <Markdown content={explanation} size="sm"/>
          </ExpandableContent>
        )}

        {hasAction === true && (
          <Flex align="flex-start" gap={6} mt={2}>
            <Box
              display="inline-flex"
              pt={2}
              c={`var(--mantine-color-${accentColor}-light-color)`}
              flex="0 0 auto"
            >
              <IconBulb size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
            </Box>
            <Text size="sm" style={{ overflowWrap: "anywhere" }}>
              <Text span fw={600}>
                {t("extensionPage.overview.diagnosticActionLabel")}
              </Text>
              {" "}
              {diagnostic.action}
            </Text>
          </Flex>
        )}
      </Stack>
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
  const [ t ] = useTranslation();
  const [ isShowingAll, setIsShowingAll ] = useState<boolean>(false);

  const sortedDiagnostics = useMemo(
    () => ExtensionsService.sortExtensionDiagnostics(diagnostics),
    [ diagnostics ]
  );

  if (sortedDiagnostics.length === 0)
  {
    return null;
  }

  const visibleDiagnostics = isShowingAll === true
    ? sortedDiagnostics
    : sortedDiagnostics.slice(0, MAXIMUM_VISIBLE_DIAGNOSTICS);
  const hiddenCount = Math.max(0, sortedDiagnostics.length - MAXIMUM_VISIBLE_DIAGNOSTICS);

  return (
    <Stack gap="xs">
      {visibleDiagnostics.map((diagnostic, index) => (
        <DiagnosticBannerItem
          key={`${diagnostic.origin}-${diagnostic.key ?? `${diagnostic.concern}-${diagnostic.title}-${diagnostic.creationDate}-${index}`}`}
          diagnostic={diagnostic}
        />
      ))}
      {hiddenCount > 0 && (
        <ActionLink
          size="xs"
          onClick={() => setIsShowingAll(previous => !previous)}
        >
          {isShowingAll === true
            ? t("extensionPage.overview.showFewerDiagnostics")
            : t("extensionPage.overview.showMoreDiagnostics", { count: hiddenCount })}
        </ActionLink>
      )}
    </Stack>
  );
}
