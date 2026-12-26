import { Fragment, ReactElement, ReactNode } from "react";
import { Badge, Button, Divider, Group, Paper, Stack, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ExtensionAiModel } from "@picteus/ws-client";

import ActionLink from "../../../../../ActionLink/ActionLink.tsx";
import Common from "../../../../../Common/Common.ts";
import CopyText from "../../../../../CopyText/CopyText.tsx";
import EmptyStateBox from "../../../../../EmptyStateBox/EmptyStateBox.tsx";
import FormatedDate from "../../../../../FormatedDate/FormatedDate.tsx";
import SearchInput from "../../../../../SearchInput/SearchInput.tsx";
import { type AiModelsRefreshStatusType } from "../../../../hooks/useRefreshExtensionAiModels.ts";


type AvailableModelsSectionPropsType =
  {
    readonly extensionName: string;
    readonly totalModelsCount: number;
    readonly configuredModelsCount: number;
    readonly unconfiguredModels: readonly ExtensionAiModel[];
    readonly filteredUnconfiguredModels: readonly ExtensionAiModel[];
    readonly newModelIds: ReadonlySet<string>;
    readonly searchQuery: string;
    readonly refreshStatus: AiModelsRefreshStatusType;
    readonly lastRefreshedAt: number | undefined;
    readonly refreshButton: ReactNode;
    readonly onSearchQueryChange: (value: string) => void;
    readonly onAddModel: (model: ExtensionAiModel) => void;
  };

export default function AvailableModelsSection({
  extensionName,
  totalModelsCount,
  configuredModelsCount,
  unconfiguredModels,
  filteredUnconfiguredModels,
  newModelIds,
  searchQuery,
  refreshStatus,
  lastRefreshedAt,
  refreshButton,
  onSearchQueryChange,
  onAddModel
}: AvailableModelsSectionPropsType): ReactElement
{
  const [ t ] = useTranslation();

  function renderStatusLine(): ReactElement
  {
    if (refreshStatus.state === "refreshing")
    {
      return (
        <Text size="xs" c="dimmed">
          {t("extensionPage.aiModels.summaryRefreshing", { name: extensionName })}
        </Text>
      );
    }

    if (refreshStatus.state === "error")
    {
      return (
        <Text size="xs" c="red">
          {t("extensionPage.aiModels.summaryRefreshFailed", { reason: refreshStatus.reason })}
          {lastRefreshedAt !== undefined && (
            <>
              {" "}
              {t("extensionPage.aiModels.summaryRefreshFailedPrevious")}
              {" "}
              <FormatedDate
                timestamp={lastRefreshedAt}
                options={{ mode: "relative", firstCharacterCase: "lower" }}
              />
              .
            </>
          )}
        </Text>
      );
    }

    if (refreshStatus.state === "completed" && lastRefreshedAt !== undefined)
    {
      return (
        <Text size="xs" c="dimmed">
          {t("extensionPage.aiModels.summaryRefreshedPrefix")}
          {" "}
          <FormatedDate
            timestamp={lastRefreshedAt}
            options={{ mode: "relative", firstCharacterCase: "lower" }}
          />
          {". "}
          {refreshStatus.newCount > 0
            ? t("extensionPage.aiModels.summaryRefreshedNew", {
              name: extensionName,
              total: totalModelsCount,
              newCount: refreshStatus.newCount,
              count: refreshStatus.newCount,
              configured: configuredModelsCount
            })
            : t("extensionPage.aiModels.summaryRefreshedNothingNew", {
              name: extensionName,
              total: totalModelsCount,
              count: totalModelsCount,
              configured: configuredModelsCount
            })}
        </Text>
      );
    }

    return (
      <Text size="xs" c="dimmed">
        {t("extensionPage.aiModels.summaryInitial", {
          name: extensionName,
          total: totalModelsCount,
          count: totalModelsCount,
          configured: configuredModelsCount
        })}
      </Text>
    );
  }

  return (
    <Stack gap="xs" mt="xs">
      <Group justify="space-between" align="center" wrap="wrap">
        <Group gap="xs" align="center">
          <Text fw={600} size="sm">
            {t("extensionConfiguration.instructions.availableModelsTitle")}
          </Text>
          <Badge variant="light" size="sm" color="gray">
            {unconfiguredModels.length}
          </Badge>
        </Group>
        <Group gap="xs" align="center" wrap="wrap">
          {unconfiguredModels.length > 2 && (
            <SearchInput
              size="xs"
              w={220}
              placeholder={t("extensionConfiguration.instructions.searchModelsPlaceholder")}
              value={searchQuery}
              onChange={onSearchQueryChange}
            />
          )}
          {refreshButton}
        </Group>
      </Group>

      {renderStatusLine()}

      {unconfiguredModels.length === 0 ? (
        <Text size="xs" c="dimmed">
          {t("extensionConfiguration.instructions.allModelsConfigured")}
        </Text>
      ) : filteredUnconfiguredModels.length === 0 ? (
        <EmptyStateBox
          title={t("extensionConfiguration.instructions.noMatchingModels")}
          action={searchQuery.trim().length > 0 ? (
            <Button
              size="xs"
              variant="default"
              onClick={() => onSearchQueryChange("")}
            >
              {t("catalog.filters.clearFilters")}
            </Button>
          ) : undefined}
        />
      ) : (
        <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
          {filteredUnconfiguredModels.map((model, index) => (
            <Fragment key={model.technicalId}>
              {index > 0 && <Divider/>}
              <Group justify="space-between" align="center" wrap="nowrap" px="md" py="xs">
                <Stack gap={2} miw={0} flex={1}>
                  <Group gap="xs" align="center" wrap="nowrap">
                    <Text fw={600} size="sm" truncate>
                      {model.name}
                    </Text>
                    {newModelIds.has(model.technicalId) === true && (
                      <Badge variant="light" color="green" size="xs" radius="sm" tt="none" flex="0 0 auto">
                        {t("extensionPage.aiModels.newBadge")}
                      </Badge>
                    )}
                  </Group>
                  {model.comment !== undefined && model.comment.trim().length > 0 && (
                    <Text size="xs" c="dimmed" lineClamp={2}>
                      {model.comment}
                    </Text>
                  )}
                  <CopyText value={model.technicalId} inline={true}>
                    <Text size="xs" c="dimmed" truncate>
                      {model.technicalId}
                    </Text>
                  </CopyText>
                </Stack>
                <ActionLink
                  size="xs"
                  flex="0 0 auto"
                  leftSection={<IconPlus size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
                  onClick={() => onAddModel(model)}
                >
                  {t("extensionPage.aiModels.addModel")}
                </ActionLink>
              </Group>
            </Fragment>
          ))}
        </Paper>
      )}
    </Stack>
  );
}
