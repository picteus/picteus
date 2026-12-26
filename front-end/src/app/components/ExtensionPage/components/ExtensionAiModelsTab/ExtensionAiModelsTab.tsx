import { Fragment, ReactElement, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  Group,
  Loader as MantineLoader,
  Paper,
  Stack,
  Text,
  Title,
  Tooltip
} from "@mantine/core";
import { IconAlertCircle, IconRefresh, IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  AiModelModality,
  CaptionInstruction,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  Extension,
  ExtensionAiModel,
  ExtensionState
} from "@picteus/ws-client";

import { ToastService } from "utils";
import {
  useAiModels,
  useDeclareExtensionAiModelsMutation,
  useExtensionInstructions,
  useExtensionSettings,
  useSaveExtensionInstructionsMutation
} from "app/hooks";
import {
  AiModelInstructionFormEntryType,
  AiModelInstructionsService,
  ErrorService,
  ExtensionInstructionCapabilitiesType,
  ExtensionsService
} from "app/services";
import Common from "../../../Common/Common.ts";
import EmptyStateBox from "../../../EmptyStateBox/EmptyStateBox.tsx";
import ErrorAlert from "../../../ErrorAlert/ErrorAlert.tsx";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";
import Loader from "../../../Loader/Loader.tsx";
import ModelInstructionCard from "../ModelInstructionCard/ModelInstructionCard.tsx";
import StickyActionFooter from "../StickyActionFooter/StickyActionFooter.tsx";
import { type AiModelsRefreshStatusType, AvailableModelsSection, BatchInstructionAccordion } from "./components";


type EmptyAiModelsCalloutPropsType =
  {
    readonly title: string;
    readonly description: string;
    readonly actionLabel?: string;
    readonly onAction?: () => void;
    readonly actions?: ReactNode;
    readonly errorAlert?: ReactNode;
  };

function EmptyAiModelsCallout({
  title,
  description,
  actionLabel,
  onAction,
  actions,
  errorAlert
}: EmptyAiModelsCalloutPropsType): ReactElement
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

type ExtensionAiModelsTabPropsType =
  {
    readonly extension: Extension;
    readonly capabilities: ExtensionInstructionCapabilitiesType;
    readonly hasSettings: boolean;
    readonly isReady: boolean;
    readonly onOpenSettingsTab?: () => void;
    readonly onDirtyChange: (isDirty: boolean) => void;
  };

export default function ExtensionAiModelsTab({
  extension,
  capabilities,
  hasSettings,
  isReady,
  onOpenSettingsTab,
  onDirtyChange
}: ExtensionAiModelsTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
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
    error: aiModelsError,
    refetch: refetchAiModels
  } = useAiModels();

  const {
    data: instructionsData,
    isLoading: isInstructionsLoading,
    isError: isInstructionsError,
    error: instructionsError,
    refetch: refetchInstructions
  } = useExtensionInstructions(
    extension.manifest.id,
    capabilities,
    isMissingRequiredSettings === false
  );

  const saveInstructionsMutation = useSaveExtensionInstructionsMutation();
  const declareAiModelsMutation = useDeclareExtensionAiModelsMutation();

  const extensionModels = useMemo<ExtensionAiModel[]>(
    () => allModels.filter(model => model.extensionId === extension.manifest.id),
    [ allModels, extension.manifest.id ]
  );

  const [ entries, setEntries ] = useState<AiModelInstructionFormEntryType[]>([]);
  const [ initialEntries, setInitialEntries ] = useState<AiModelInstructionFormEntryType[]>([]);
  const [ expandedModelId, setExpandedModelId ] = useState<string | undefined>(undefined);
  const [ searchQuery, setSearchQuery ] = useState<string>("");
  const [ batchCaptionQuestion, setBatchCaptionQuestion ] = useState<string>(AiModelInstructionsService.DEFAULT_CAPTION_QUESTION);
  const [ batchEligibleTagsQuestion, setBatchEligibleTagsQuestion ] = useState<string>(AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS_QUESTION);
  const [ batchEligibleTags, setBatchEligibleTags ] = useState<string[]>(() => [ ...AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS ]);
  const [ saveErrorMessage, setSaveErrorMessage ] = useState<string | undefined>(undefined);
  const [ refreshStatus, setRefreshStatus ] = useState<AiModelsRefreshStatusType>({ state: "idle" });
  const [ lastRefreshedAt, setLastRefreshedAt ] = useState<number | undefined>(undefined);
  const [ newModelIds, setNewModelIds ] = useState<ReadonlySet<string>>(() => new Set<string>());

  const initializedKeyRef = useRef<string | undefined>(undefined);
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const entryCardElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingScrollModelIdRef = useRef<string | undefined>(undefined);

  useEffect(() =>
  {
    setExpandedModelId(undefined);
    setBatchCaptionQuestion(AiModelInstructionsService.DEFAULT_CAPTION_QUESTION);
    setBatchEligibleTagsQuestion(AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS_QUESTION);
    setBatchEligibleTags([ ...AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS ]);
    setRefreshStatus({ state: "idle" });
    setLastRefreshedAt(undefined);
    setNewModelIds(new Set<string>());
  }, [ extension.manifest.id ]);

  useEffect(() =>
  {
    if (instructionsData === undefined || isAiModelsLoading === true)
    {
      return;
    }

    const modelsSignature = extensionModels
      .map(model => `${model.technicalId}:${model.name}:${model.comment ?? ""}:${(model.modalities ?? []).join(",")}`)
      .join("|");
    const syncKey = `${extension.manifest.id}:${modelsSignature}:${instructionsData.captionInstructions.length}:${instructionsData.eligibleTagsInstructions.length}:${instructionsData.embeddingInstructions.length}`;
    if (initializedKeyRef.current === syncKey)
    {
      return;
    }
    initializedKeyRef.current = syncKey;

    const built = AiModelInstructionsService.buildModelInstructionEntries(
      extensionModels,
      instructionsData.captionInstructions,
      instructionsData.eligibleTagsInstructions,
      instructionsData.embeddingInstructions
    );
    setEntries(AiModelInstructionsService.cloneInstructionEntries(built));
    setInitialEntries(AiModelInstructionsService.cloneInstructionEntries(built));
    setSaveErrorMessage(undefined);
  }, [ extension.manifest.id, extensionModels, instructionsData, isAiModelsLoading ]);

  const isRefreshing = refreshStatus.state === "refreshing";

  const dirtyCount = useMemo<number>(
    () => AiModelInstructionsService.countInstructionChanges(
      entries,
      initialEntries,
      capabilities.hasCaptionCapability,
      capabilities.hasEligibleTagsCapability,
      capabilities.hasEmbeddingsCapability
    ),
    [ entries, initialEntries, capabilities ]
  );

  const isValid = useMemo<boolean>(
    () => AiModelInstructionsService.areInstructionEntriesValid(entries, capabilities.hasEligibleTagsCapability),
    [ entries, capabilities.hasEligibleTagsCapability ]
  );

  useEffect(() =>
  {
    onDirtyChange(dirtyCount > 0);
  }, [ dirtyCount, onDirtyChange ]);

  useEffect(() =>
  {
    return () =>
    {
      onDirtyChange(false);
    };
  }, [ onDirtyChange ]);

  useEffect(() =>
  {
    const targetTechnicalId = pendingScrollModelIdRef.current;
    if (targetTechnicalId === undefined)
    {
      return;
    }

    const animationFrameId = requestAnimationFrame(() =>
    {
      const targetElement = entryCardElementsRef.current.get(targetTechnicalId);
      if (targetElement === undefined)
      {
        return;
      }
      pendingScrollModelIdRef.current = undefined;

      const viewportElement = scrollViewportRef.current;
      if (viewportElement !== null)
      {
        const viewportRect = viewportElement.getBoundingClientRect();
        const targetRect = targetElement.getBoundingClientRect();
        const isFullyVisible = targetRect.top >= viewportRect.top && targetRect.bottom <= viewportRect.bottom;
        if (isFullyVisible === false)
        {
          const topOffset = targetRect.top - viewportRect.top + viewportElement.scrollTop - 16;
          viewportElement.scrollTo({
            top: Math.max(0, topOffset),
            behavior: "smooth"
          });
        }
        return;
      }
      targetElement.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    return () =>
    {
      cancelAnimationFrame(animationFrameId);
    };
  }, [ entries ]);

  const unconfiguredModels = useMemo<ExtensionAiModel[]>(() =>
  {
    const configuredIds = new Set<string>(entries.map(entry => entry.technicalId));
    const eligible = extensionModels.filter(model =>
    {
      if (configuredIds.has(model.technicalId) === true)
      {
        return false;
      }
      const {
        supportsCaptions,
        supportsEligibleTags,
        supportsEmbeddings
      } = AiModelInstructionsService.getModelSupportedCapabilities(model.modalities, capabilities);
      return supportsCaptions || supportsEligibleTags || supportsEmbeddings;
    });

    if (newModelIds.size === 0)
    {
      return eligible;
    }

    return [ ...eligible ].sort((firstModel, secondModel) =>
    {
      const firstIsNew = newModelIds.has(firstModel.technicalId);
      const secondIsNew = newModelIds.has(secondModel.technicalId);
      if (firstIsNew !== secondIsNew)
      {
        return firstIsNew === true ? -1 : 1;
      }
      return 0;
    });
  }, [ extensionModels, entries, capabilities, newModelIds ]);

  const filteredUnconfiguredModels = useMemo<ExtensionAiModel[]>(() =>
  {
    const normalized = searchQuery.trim().toLowerCase();
    if (normalized.length === 0)
    {
      return unconfiguredModels;
    }
    return unconfiguredModels.filter(model =>
      model.name.toLowerCase().includes(normalized) ||
      model.technicalId.toLowerCase().includes(normalized) ||
      (model.comment?.toLowerCase().includes(normalized) ?? false)
    );
  }, [ unconfiguredModels, searchQuery ]);

  const hasBatchCaptionInput = capabilities.hasCaptionCapability === true && batchCaptionQuestion.trim().length > 0;
  const hasBatchTagsInput = capabilities.hasEligibleTagsCapability === true
    && (batchEligibleTagsQuestion.trim().length > 0 || batchEligibleTags.length > 0);
  const hasBatchContent = hasBatchCaptionInput === true || hasBatchTagsInput === true;

  const batchAffectedModels = useMemo<AiModelInstructionFormEntryType[]>(() =>
  {
    return entries.filter(entry =>
    {
      if (hasBatchContent === false)
      {
        return (capabilities.hasCaptionCapability === true && entry.captionEnabled === true)
          || (capabilities.hasEligibleTagsCapability === true && entry.eligibleTagsEnabled === true);
      }
      return (hasBatchCaptionInput === true && entry.captionEnabled === true)
        || (hasBatchTagsInput === true && entry.eligibleTagsEnabled === true);
    });
  }, [ entries, hasBatchContent, hasBatchCaptionInput, hasBatchTagsInput, capabilities.hasCaptionCapability, capabilities.hasEligibleTagsCapability ]);

  function handleEntryChange(updatedEntry: AiModelInstructionFormEntryType): void
  {
    setEntries(previous => previous.map(entry =>
      entry.technicalId === updatedEntry.technicalId ? updatedEntry : entry
    ));
  }

  function handleAddModel(model: ExtensionAiModel): void
  {
    const {
      supportsCaptions,
      supportsEligibleTags,
      supportsEmbeddings
    } = AiModelInstructionsService.getModelSupportedCapabilities(model.modalities, capabilities);

    const newEntry: AiModelInstructionFormEntryType = {
      technicalId: model.technicalId,
      name: model.name,
      comment: model.comment,
      modalities: model.modalities,
      captionEnabled: supportsCaptions,
      captionIsAuto: false,
      captionQuestion: batchCaptionQuestion.trim().length > 0
        ? batchCaptionQuestion.trim()
        : AiModelInstructionsService.DEFAULT_CAPTION_QUESTION,
      eligibleTagsEnabled: supportsEligibleTags,
      eligibleTagsIsAuto: false,
      eligibleTagsQuestion: batchEligibleTagsQuestion.trim().length > 0
        ? batchEligibleTagsQuestion.trim()
        : AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS_QUESTION,
      eligibleTags: batchEligibleTags.length > 0
        ? [ ...batchEligibleTags ]
        : [ ...AiModelInstructionsService.DEFAULT_ELIGIBLE_TAGS ],
      embeddingEnabled: supportsEmbeddings,
      embeddingIsAuto: false
    };
    pendingScrollModelIdRef.current = model.technicalId;
    setExpandedModelId(model.technicalId);
    setEntries(previous => [ ...previous, newEntry ]);
  }

  function handleRemoveModel(technicalId: string): void
  {
    setEntries(previous => previous.filter(entry => entry.technicalId !== technicalId));
    setExpandedModelId(previous => (previous === technicalId ? undefined : previous));
  }

  function handleApplyBatch(): void
  {
    setEntries(previous => previous.map(entry =>
    {
      const updated = { ...entry };
      if (hasBatchCaptionInput === true && entry.captionEnabled === true)
      {
        updated.captionQuestion = batchCaptionQuestion.trim();
      }
      if (hasBatchTagsInput === true && entry.eligibleTagsEnabled === true)
      {
        if (batchEligibleTagsQuestion.trim().length > 0)
        {
          updated.eligibleTagsQuestion = batchEligibleTagsQuestion.trim();
        }
        if (batchEligibleTags.length > 0)
        {
          updated.eligibleTags = [ ...batchEligibleTags ];
        }
      }
      return updated;
    }));
  }

  function handleCancel(): void
  {
    setEntries(AiModelInstructionsService.cloneInstructionEntries(initialEntries));
    setSaveErrorMessage(undefined);
  }

  async function handleSave(): Promise<void>
  {
    if (isValid === false)
    {
      return;
    }

    setSaveErrorMessage(undefined);
    try
    {
      const captionInstructions: CaptionInstruction[] | undefined = capabilities.hasCaptionCapability === true
        ? entries
          .filter(entry => AiModelInstructionsService.modelSupportsModality(entry.modalities, AiModelModality.ImageCaptions))
          .map(entry => ({
            aiModelTechnicalId: entry.technicalId,
            enabled: entry.captionEnabled,
            isAuto: entry.captionIsAuto,
            question: entry.captionQuestion.trim()
          }))
        : undefined;

      const eligibleTagsInstructions: EligibleTagsInstruction[] | undefined = capabilities.hasEligibleTagsCapability === true
        ? entries
          .filter(entry => AiModelInstructionsService.modelSupportsModality(entry.modalities, AiModelModality.ImageEligibleTags))
          .map(entry => ({
            aiModelTechnicalId: entry.technicalId,
            enabled: entry.eligibleTagsEnabled,
            isAuto: entry.eligibleTagsIsAuto,
            question: entry.eligibleTagsQuestion.trim(),
            tags: entry.eligibleTags
          }))
        : undefined;

      const embeddingInstructions: EmbeddingInstruction[] | undefined = capabilities.hasEmbeddingsCapability === true
        ? entries
          .filter(entry => AiModelInstructionsService.modelSupportsModality(entry.modalities, AiModelModality.ImageEmbeddings))
          .map(entry => ({
            aiModelTechnicalId: entry.technicalId,
            enabled: entry.embeddingEnabled,
            isAuto: entry.embeddingIsAuto
          }))
        : undefined;

      await saveInstructionsMutation.mutateAsync({
        extensionId: extension.manifest.id,
        captionInstructions,
        eligibleTagsInstructions,
        embeddingInstructions
      });

      const savedSnapshot = AiModelInstructionsService.cloneInstructionEntries(entries);
      setInitialEntries(savedSnapshot);
      ToastService.success(t("extensionPage.aiModels.saveSuccess"));
    }
    catch (error)
    {
      const reason = await ErrorService.extractErrorReason(error);
      setSaveErrorMessage(reason.length > 0 ? reason : t("extensionPage.aiModels.saveError"));
    }
  }

  async function handleDeclareAiModels(): Promise<void>
  {
    const previousIds = new Set<string>(extensionModels.map(model => model.technicalId));
    setRefreshStatus({ state: "refreshing" });
    try
    {
      const declaredModels = await declareAiModelsMutation.mutateAsync({ id: extension.manifest.id });
      const discoveredIds = new Set<string>();
      for (const model of declaredModels)
      {
        if (previousIds.has(model.technicalId) === false)
        {
          discoveredIds.add(model.technicalId);
        }
      }
      setNewModelIds(discoveredIds);
      setLastRefreshedAt(Date.now());
      setRefreshStatus({ state: "completed", newCount: discoveredIds.size });
    }
    catch (error)
    {
      const reason = await ErrorService.extractErrorReason(error);
      setRefreshStatus({
        state: "error",
        reason: reason.length > 0 ? reason : t("extensionPage.aiModels.declareError")
      });
    }
  }

  const isDeclareDisabled = isReady === false || dirtyCount > 0 || isRefreshing === true;
  const declareDisabledTooltip = isReady === false
    ? t("extensionPage.aiModels.declareDisabledDisconnected")
    : dirtyCount > 0
      ? t("extensionPage.aiModels.declareDisabledUnsaved")
      : undefined;

  function renderRefreshButton(variant: "filled" | "light" | "default", size: "xs" | "sm"): ReactElement
  {
    const button = (
      <Button
        size={size}
        variant={variant}
        leftSection={isRefreshing === true ? (
          <MantineLoader size={Common.IconXSmallSize}/>
        ) : (
          <IconRefresh size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
        )}
        disabled={isDeclareDisabled}
        onClick={() => void handleDeclareAiModels()}
      >
        {t("button.refresh")}
      </Button>
    );

    if (declareDisabledTooltip !== undefined && isRefreshing === false)
    {
      return (
        <Tooltip label={declareDisabledTooltip} withArrow>
          <span>{button}</span>
        </Tooltip>
      );
    }
    return button;
  }

  if (isMissingRequiredSettings === true)
  {
    return (
      <EmptyAiModelsCallout
        title={t("extensionPage.aiModels.missingSettingsTitle", { name: extension.manifest.name })}
        description={t("extensionPage.aiModels.missingSettingsDescription", { name: extension.manifest.name })}
        actionLabel={onOpenSettingsTab !== undefined ? t("extensionPage.aiModels.openSettings") : undefined}
        onAction={onOpenSettingsTab}
      />
    );
  }

  if (isSettingsLoading === true || isAiModelsLoading === true || isInstructionsLoading === true)
  {
    return (
      <Box p="md" flex={1}>
        <Loader/>
      </Box>
    );
  }

  if (isAiModelsError === true || isInstructionsError === true)
  {
    const errorMessage = aiModelsError?.message ?? instructionsError?.message;
    return (
      <Flex flex={1} align="center" justify="center" p="xl">
        <Paper withBorder p="xl" radius="md" maw={480} w="100%">
          <Stack align="center" gap="sm" ta="center">
            <IconAlertCircle size={Common.IconLargeSize} stroke={Common.IconStrokeSize} color="var(--mantine-color-red-6)"/>
            <Title order={4}>
              {t("extensionConfiguration.instructions.loadErrorTitle", { name: extension.manifest.name })}
            </Title>
            {errorMessage && (
              <Text size="sm" c="dimmed">
                {errorMessage}
              </Text>
            )}
            <Button
              mt="xs"
              variant="light"
              onClick={() =>
              {
                void refetchAiModels();
                void refetchInstructions();
              }}
            >
              {t("button.retry")}
            </Button>
          </Stack>
        </Paper>
      </Flex>
    );
  }

  if (extensionModels.length === 0)
  {
    if (isEnabled === false)
    {
      return (
        <EmptyAiModelsCallout
          title={t("extensionPage.aiModels.noModelsDisabledTitle", { name: extension.manifest.name })}
          description={t("extensionPage.aiModels.noModelsDisabledDescription", { name: extension.manifest.name })}
        />
      );
    }

    return (
      <EmptyAiModelsCallout
        title={t("extensionPage.aiModels.noModelsAvailableTitle", { name: extension.manifest.name })}
        description={onOpenSettingsTab !== undefined
          ? t("extensionPage.aiModels.noModelsAvailableWithSettingsDescription", { name: extension.manifest.name })
          : t("extensionPage.aiModels.noModelsAvailableDescription", { name: extension.manifest.name })}
        actionLabel={onOpenSettingsTab !== undefined ? t("extensionPage.aiModels.openSettings") : undefined}
        onAction={onOpenSettingsTab}
        actions={renderRefreshButton(
          onOpenSettingsTab !== undefined ? "light" : "filled",
          "sm"
        )}
        errorAlert={refreshStatus.state === "error" ? (
          <ErrorAlert
            title={t("extensionPage.aiModels.declareError")}
            message={refreshStatus.reason}
            onRetry={() => void handleDeclareAiModels()}
            isRetrying={isRefreshing}
          />
        ) : undefined}
      />
    );
  }

  const shouldShowBatchAccordion =
    entries.length >= 2 &&
    (capabilities.hasCaptionCapability === true || capabilities.hasEligibleTagsCapability === true);

  return (
    <Flex direction="column" flex={1} mih={0}>
      <FlexScrollArea viewportRef={scrollViewportRef}>
        <Stack gap="md" p="md">
          {saveErrorMessage !== undefined && (
            <ErrorAlert
              title={t("extensionPage.aiModels.saveError")}
              message={saveErrorMessage}
              onRetry={() => void handleSave()}
              isRetrying={saveInstructionsMutation.isPending}
            />
          )}

          {shouldShowBatchAccordion === true && (
            <BatchInstructionAccordion
              hasCaptionCapability={capabilities.hasCaptionCapability}
              hasEligibleTagsCapability={capabilities.hasEligibleTagsCapability}
              batchCaptionQuestion={batchCaptionQuestion}
              batchEligibleTagsQuestion={batchEligibleTagsQuestion}
              batchEligibleTags={batchEligibleTags}
              hasBatchContent={hasBatchContent}
              affectedModels={batchAffectedModels}
              onBatchCaptionQuestionChange={setBatchCaptionQuestion}
              onBatchEligibleTagsQuestionChange={setBatchEligibleTagsQuestion}
              onBatchEligibleTagsChange={setBatchEligibleTags}
              onApply={handleApplyBatch}
            />
          )}

          {entries.length === 0 ? (
            <EmptyStateBox
              icon={<IconSparkles size={Common.IconMediumSize} stroke={Common.IconStrokeSize}/>}
              title={t("extensionPage.aiModels.emptyTitle")}
              description={t("extensionPage.aiModels.emptyDescription", { name: extension.manifest.name })}
            />
          ) : (
            <Stack gap="xs">
              <Group gap="xs" align="center">
                <Text fw={600} size="sm">
                  {t("extensionConfiguration.instructions.configuredModelsTitle")}
                </Text>
                <Badge variant="light" size="sm" color="gray">
                  {entries.length}
                </Badge>
              </Group>
              <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
                {entries.map((entry, index) => (
                  <Fragment key={entry.technicalId}>
                    {index > 0 && <Divider/>}
                    <Box
                      ref={element =>
                      {
                        if (element !== null)
                        {
                          entryCardElementsRef.current.set(entry.technicalId, element);
                        }
                        else
                        {
                          entryCardElementsRef.current.delete(entry.technicalId);
                        }
                      }}
                    >
                      <ModelInstructionCard
                        modelEntry={entry}
                        isExpanded={expandedModelId === entry.technicalId}
                        hasCaptionCapability={capabilities.hasCaptionCapability}
                        hasEligibleTagsCapability={capabilities.hasEligibleTagsCapability}
                        hasEmbeddingsCapability={capabilities.hasEmbeddingsCapability}
                        onToggleExpanded={() =>
                        {
                          setExpandedModelId(previous =>
                            previous === entry.technicalId ? undefined : entry.technicalId
                          );
                        }}
                        onChange={handleEntryChange}
                        onDelete={handleRemoveModel}
                      />
                    </Box>
                  </Fragment>
                ))}
              </Paper>
            </Stack>
          )}

          <AvailableModelsSection
            extensionName={extension.manifest.name}
            totalModelsCount={extensionModels.length}
            configuredModelsCount={entries.length}
            unconfiguredModels={unconfiguredModels}
            filteredUnconfiguredModels={filteredUnconfiguredModels}
            newModelIds={newModelIds}
            searchQuery={searchQuery}
            refreshStatus={refreshStatus}
            lastRefreshedAt={lastRefreshedAt}
            refreshButton={renderRefreshButton("default", "xs")}
            onSearchQueryChange={setSearchQuery}
            onAddModel={handleAddModel}
          />
        </Stack>
      </FlexScrollArea>

      <StickyActionFooter
        dirtyCount={dirtyCount}
        isSaving={saveInstructionsMutation.isPending}
        isSaveDisabled={dirtyCount === 0 || isValid === false}
        onCancel={handleCancel}
        onSave={() => void handleSave()}
      />
    </Flex>
  );
}
