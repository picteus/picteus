import { Fragment, ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Box, Button, Divider, Flex, Group, Paper, SegmentedControl, Stack, Text, Title } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { AiModelModality, Extension, ExtensionAiModel, ExtensionState } from "@picteus/ws-client";

import { useAiModels, useExtensionSettings, useImageGenerationModal } from "app/hooks";
import { ExtensionsService, GenerationService } from "app/services";
import Common from "../../../Common/Common.ts";
import EmptyStateBox from "../../../EmptyStateBox/EmptyStateBox.tsx";
import ErrorAlert from "../../../ErrorAlert/ErrorAlert.tsx";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";
import FormatedDate from "../../../FormatedDate/FormatedDate.tsx";
import Loader from "../../../Loader/Loader.tsx";
import SearchInput from "../../../SearchInput/SearchInput.tsx";
import useRefreshExtensionAiModels from "../../hooks/useRefreshExtensionAiModels.ts";
import AiModelsEmptyCallout, { RefreshAiModelsButton } from "../AiModelsEmptyCallout/AiModelsEmptyCallout.tsx";
import { GenerationModelRow } from "./components";
import { collectAvailableGenerationModalities } from "./generationModelFormatting.ts";


type ModalityFilterValueType = "all" | AiModelModality;

type ExtensionGenerationModelsTabPropsType =
  {
    readonly extension: Extension;
    readonly hasSettings: boolean;
    readonly isReady: boolean;
    readonly onOpenSettingsTab?: () => void;
  };

export default function ExtensionGenerationModelsTab({
  extension,
  hasSettings,
  isReady,
  onOpenSettingsTab
}: ExtensionGenerationModelsTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const openImageGenerationModal = useImageGenerationModal();

  const isEnabled = extension.state === ExtensionState.Enabled;
  const {
    data: settingsData,
    isLoading: isSettingsLoading
  } = useExtensionSettings(extension.manifest.id, hasSettings === true && isEnabled === true);

  const isMissingRequiredSettings = isEnabled === true &&
    hasSettings === true &&
    isSettingsLoading === false &&
    ExtensionsService.hasMissingRequiredSettings(extension.manifest, settingsData?.value) === true;

  const {
    data: allModels = [],
    isLoading: isAiModelsLoading,
    isError: isAiModelsError,
    error: aiModelsError
  } = useAiModels();

  const generationModels = useMemo<ExtensionAiModel[]>(
    () => GenerationService.filterGenerationModels(
      allModels.filter(model => model.extensionId === extension.manifest.id)
    ),
    [ allModels, extension.manifest.id ]
  );

  const [ searchQuery, setSearchQuery ] = useState<string>("");
  const [ modalityFilter, setModalityFilter ] = useState<ModalityFilterValueType>("all");

  useEffect(() =>
  {
    setSearchQuery("");
    setModalityFilter("all");
  }, [ extension.manifest.id ]);

  const {
    refreshStatus,
    lastRefreshedAt,
    newModelIds,
    isRefreshing,
    isDeclareDisabled,
    declareDisabledTooltip,
    handleDeclareAiModels
  } = useRefreshExtensionAiModels({
    extensionId: extension.manifest.id,
    currentModels: generationModels,
    filterDeclaredModels: GenerationService.filterGenerationModels,
    isReady
  });

  const availableModalities = useMemo<AiModelModality[]>(
    () => collectAvailableGenerationModalities(generationModels),
    [ generationModels ]
  );

  const effectiveModalityFilter: ModalityFilterValueType =
    modalityFilter !== "all" && availableModalities.includes(modalityFilter) === true
      ? modalityFilter
      : "all";

  const filteredModels = useMemo<ExtensionAiModel[]>(() =>
  {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return generationModels.filter(model =>
    {
      if (effectiveModalityFilter !== "all"
        && GenerationService.getModelGenerationModalities(model).includes(effectiveModalityFilter) === false)
      {
        return false;
      }
      if (normalizedQuery.length === 0)
      {
        return true;
      }
      return model.name.toLowerCase().includes(normalizedQuery) === true
        || model.technicalId.toLowerCase().includes(normalizedQuery) === true
        || (model.comment ?? "").toLowerCase().includes(normalizedQuery) === true;
    });
  }, [ generationModels, effectiveModalityFilter, searchQuery ]);

  const handleGenerateWithModel = useCallback((model: ExtensionAiModel): void =>
  {
    openImageGenerationModal({
      initialModel: {
        extensionId: extension.manifest.id,
        technicalId: model.technicalId
      }
    });
  }, [ extension.manifest.id, openImageGenerationModal ]);

  const isGenerateDisabled = isEnabled === false || isReady === false;
  const generateDisabledTooltip = isEnabled === false
    ? t("extensionPage.commands.runDisabledPaused", { name: extension.manifest.name })
    : (isReady === false ? t("extensionPage.commands.runDisabledNotReady", { name: extension.manifest.name }) : undefined);

  if (isMissingRequiredSettings === true)
  {
    return (
      <AiModelsEmptyCallout
        title={t("extensionPage.generationModels.missingSettingsTitle", { name: extension.manifest.name })}
        description={t("extensionPage.generationModels.missingSettingsDescription", { name: extension.manifest.name })}
        actionLabel={onOpenSettingsTab !== undefined ? t("extensionPage.aiModels.openSettings") : undefined}
        onAction={onOpenSettingsTab}
      />
    );
  }

  if (isSettingsLoading === true || isAiModelsLoading === true)
  {
    return (
      <Box p="md" flex={1}>
        <Loader/>
      </Box>
    );
  }

  if (isAiModelsError === true)
  {
    return (
      <Flex flex={1} align="center" justify="center" p="xl">
        <Paper withBorder p="xl" radius="md" maw={480} w="100%">
          <Stack align="center" gap="sm" ta="center">
            <IconAlertCircle size={Common.IconLargeSize} stroke={Common.IconStrokeSize} color="var(--mantine-color-red-6)"/>
            <Title order={4}>
              {t("extensionConfiguration.instructions.loadErrorTitle", { name: extension.manifest.name })}
            </Title>
            {aiModelsError?.message !== undefined && (
              <Text size="sm" c="dimmed">
                {aiModelsError.message}
              </Text>
            )}
          </Stack>
        </Paper>
      </Flex>
    );
  }

  if (generationModels.length === 0)
  {
    if (isEnabled === false)
    {
      return (
        <AiModelsEmptyCallout
          title={t("extensionPage.generationModels.noModelsDisabledTitle", { name: extension.manifest.name })}
          description={t("extensionPage.generationModels.noModelsDisabledDescription", { name: extension.manifest.name })}
        />
      );
    }

    return (
      <AiModelsEmptyCallout
        title={t("extensionPage.generationModels.noModelsAvailableTitle", { name: extension.manifest.name })}
        description={onOpenSettingsTab !== undefined
          ? t("extensionPage.generationModels.noModelsAvailableWithSettingsDescription", { name: extension.manifest.name })
          : t("extensionPage.generationModels.noModelsAvailableDescription", { name: extension.manifest.name })}
        actions={(
          <>
            <RefreshAiModelsButton
              variant="filled"
              size="sm"
              isRefreshing={isRefreshing}
              isDisabled={isDeclareDisabled}
              disabledTooltip={declareDisabledTooltip}
              onClick={() => void handleDeclareAiModels()}
            />
            {onOpenSettingsTab !== undefined && (
              <Button variant="light" onClick={onOpenSettingsTab}>
                {t("extensionPage.aiModels.openSettings")}
              </Button>
            )}
          </>
        )}
        errorAlert={refreshStatus.state === "error" ? (
          <ErrorAlert
            title={t("extensionPage.aiModels.declareError")}
            message={refreshStatus.reason}
          />
        ) : undefined}
      />
    );
  }

  const modalityFilterData = [
    { value: "all", label: t("field.all") },
    ...availableModalities.map(modality => ({
      value: modality,
      label: t(GenerationService.getModalityTranslationKey(modality))
    }))
  ];

  const hasActiveFilters = searchQuery.trim().length > 0 || effectiveModalityFilter !== "all";

  return (
    <FlexScrollArea>
      <Box p="md">
        <Stack gap="md">
          {refreshStatus.state === "error" && (
            <ErrorAlert
              title={t("extensionPage.aiModels.declareError")}
              message={refreshStatus.reason}
            />
          )}

          <Stack gap="xs">
            <Group justify="space-between" align="center" wrap="wrap">
              <Group gap="xs" align="center">
                <Text fw={600} size="sm">
                  {t("extensionConfiguration.instructions.availableModelsTitle")}
                </Text>
                <Badge variant="light" size="sm" color="gray">
                  {generationModels.length}
                </Badge>
              </Group>

              <Group gap="xs" align="center" wrap="wrap">
                {availableModalities.length > 1 && (
                  <SegmentedControl
                    size="xs"
                    value={effectiveModalityFilter}
                    onChange={value => setModalityFilter(value as ModalityFilterValueType)}
                    data={modalityFilterData}
                  />
                )}
                {generationModels.length > 2 && (
                  <SearchInput
                    size="xs"
                    w={220}
                    placeholder={t("extensionPage.generationModels.searchPlaceholder")}
                    value={searchQuery}
                    onChange={setSearchQuery}
                  />
                )}
                <RefreshAiModelsButton
                  variant="default"
                  size="xs"
                  isRefreshing={isRefreshing}
                  isDisabled={isDeclareDisabled}
                  disabledTooltip={declareDisabledTooltip}
                  onClick={() => void handleDeclareAiModels()}
                />
              </Group>
            </Group>

            <Text size="xs" c="dimmed">
              {t("extensionPage.generationModels.declaredCount", { count: generationModels.length })}
              {refreshStatus.state === "completed" && lastRefreshedAt !== undefined && (
                <>
                  {" "}
                  {Common.DotSymbol}
                  {" "}
                  {t("extensionPage.aiModels.summaryRefreshedPrefix")}
                  {" "}
                  <FormatedDate
                    timestamp={lastRefreshedAt}
                    options={{ mode: "relative", withSeconds: true, firstCharacterCase: "lower" }}
                  />
                  {refreshStatus.newCount > 0 && (
                    <>
                      {" "}
                      {Common.DotSymbol}
                      {" "}
                      {t("extensionPage.aiModels.summaryRefreshedNew", { count: refreshStatus.newCount })}
                    </>
                  )}
                </>
              )}
            </Text>
          </Stack>

          {filteredModels.length === 0 ? (
            <EmptyStateBox
              title={t("extensionConfiguration.instructions.noMatchingModels")}
              action={hasActiveFilters === true ? (
                <Button
                  size="xs"
                  variant="default"
                  onClick={() =>
                  {
                    setSearchQuery("");
                    setModalityFilter("all");
                  }}
                >
                  {t("catalog.filters.clearFilters")}
                </Button>
              ) : undefined}
            />
          ) : (
            <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
              {filteredModels.map((model, index) => (
                <Fragment key={model.technicalId}>
                  {index > 0 && <Divider/>}
                  <GenerationModelRow
                    model={model}
                    isNew={newModelIds.has(model.technicalId)}
                    isGenerateDisabled={isGenerateDisabled}
                    generateDisabledTooltip={generateDisabledTooltip}
                    onGenerate={handleGenerateWithModel}
                  />
                </Fragment>
              ))}
            </Paper>
          )}
        </Stack>
      </Box>
    </FlexScrollArea>
  );
}
