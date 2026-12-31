import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Anchor, Group, Text } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { CreateGenerationJob, Extension, ExtensionAiModel, GenerationJobStatus } from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { useModalContext } from "app/context";
import {
  useAiModels,
  useCreateGenerationJobMutation,
  useExtensions,
  useGenerationJob,
  useImageSummariesByIds,
  useOpenGeneratedImagesInDesk
} from "app/hooks";
import { type GenerationInitialConfigurationType, GenerationService } from "app/services";
import Common from "../Common/Common.ts";
import EmptyStateBox from "../EmptyStateBox/EmptyStateBox.tsx";
import GenerationStatusPill from "../GenerationStatusPill/GenerationStatusPill.tsx";
import LoadingView from "../LoadingView/LoadingView.tsx";
import { GenerationComposer } from "./components";


const EMPTY_SEED_IMAGES: readonly ImageOrSummary[] = [];

function extractErrorMessage(error: unknown): string
{
  if (error instanceof Error && error.message.length > 0)
  {
    return error.message;
  }
  return String(error);
}

export type ImageGenerationInitialModelType =
  {
    readonly extensionId: string;
    readonly technicalId: string;
  };

type ImageGenerationModalPropsType =
  {
    readonly seedImages?: readonly ImageOrSummary[];
    readonly initialJob?: GenerationInitialConfigurationType;
    readonly initialModel?: ImageGenerationInitialModelType;
  };

export default function ImageGenerationModal({
  seedImages = EMPTY_SEED_IMAGES,
  initialJob,
  initialModel
}: ImageGenerationModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const openGeneratedImagesInDesk = useOpenGeneratedImagesInDesk();
  const openedJobIdRef = useRef<string | undefined>(undefined);

  const { data: aiModels = [], isLoading: isLoadingModels } = useAiModels();
  const { data: extensions = [] } = useExtensions();
  const createJobMutation = useCreateGenerationJobMutation();

  const [ activeJobId, setActiveJobId ] = useState<string | undefined>(undefined);
  const [ submitErrorMessage, setSubmitErrorMessage ] = useState<string | undefined>(undefined);

  const { data: activeJob } = useGenerationJob(activeJobId);
  const isGenerating = activeJob !== undefined && GenerationService.isActiveJobStatus(activeJob.status) === true;

  const compatibleModels = useMemo<ExtensionAiModel[]>(
    () => (seedImages.length > 0
      ? GenerationService.filterCompatibleModelsForSeedImages(aiModels, seedImages)
      : GenerationService.filterGenerationModels(aiModels)),
    [ aiModels, seedImages ]
  );

  const extensionsById = useMemo<Map<string, Extension>>(
    () => new Map<string, Extension>(extensions.map(extension => [ extension.manifest.id, extension ])),
    [ extensions ]
  );

  const initialTargetRepositoryId = useMemo<string | undefined>(
    () => initialJob?.targetRepositoryId ?? GenerationService.resolveDefaultTargetRepositoryId(seedImages),
    [ initialJob, seedImages ]
  );

  const handleSubmit = useCallback(async (request: CreateGenerationJob): Promise<void> =>
  {
    setSubmitErrorMessage(undefined);
    try
    {
      const createdJob = await createJobMutation.mutateAsync(request);
      setActiveJobId(createdJob.id);
    }
    catch (error: unknown)
    {
      setSubmitErrorMessage(extractErrorMessage(error));
    }
  }, [ createJobMutation ]);

  const outputImageIds = useMemo<string[]>(
    () => (activeJob !== undefined && activeJob.status === GenerationJobStatus.Completed
      ? GenerationService.extractOutputImageIds(activeJob)
      : []),
    [ activeJob ]
  );

  const { summaries: outputImageSummaries } = useImageSummariesByIds(outputImageIds, {
    scope: "imageGenerationModal"
  });

  const handleOpenInDesk = useCallback((): void =>
  {
    if (activeJob === undefined || outputImageSummaries.length === 0)
    {
      return;
    }
    void openGeneratedImagesInDesk({ job: activeJob, outputImages: outputImageSummaries }).then(() =>
    {
      modalContext?.requestClose();
    });
  }, [ activeJob, outputImageSummaries, openGeneratedImagesInDesk, modalContext ]);

  useEffect(() =>
  {
    if (
      activeJob !== undefined
      && activeJob.status === GenerationJobStatus.Completed
      && outputImageSummaries.length > 0
      && openedJobIdRef.current !== activeJob.id
    )
    {
      openedJobIdRef.current = activeJob.id;
      handleOpenInDesk();
    }
  }, [ activeJob, outputImageSummaries, handleOpenInDesk ]);

  const footerLeftSection = useMemo<ReactElement | undefined>(() =>
  {
    if (activeJob === undefined)
    {
      return undefined;
    }

    if (GenerationService.isActiveJobStatus(activeJob.status) === true)
    {
      const progressMessage = activeJob.progress?.message ?? t("generation.stage.inProgressFallback");
      const progressText = activeJob.progress?.percentage !== undefined
        ? `${progressMessage} (${Math.round(activeJob.progress.percentage)}%)`
        : progressMessage;
      return (
        <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
          <GenerationStatusPill status={activeJob.status}/>
          <Text size="xs" c="dimmed" truncate="end">
            {progressText}
          </Text>
        </Group>
      );
    }

    if (activeJob.status === GenerationJobStatus.Completed)
    {
      return (
        <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
          <GenerationStatusPill status={activeJob.status}/>
          {outputImageSummaries.length > 0 ? (
            <Anchor
              component="button"
              type="button"
              size="xs"
              onClick={handleOpenInDesk}
            >
              {t("generation.modal.openInDesk", { count: outputImageSummaries.length })}
            </Anchor>
          ) : (
            <Text size="xs" c="dimmed" truncate="end">
              {t("generation.stage.noOutputImages")}
            </Text>
          )}
        </Group>
      );
    }

    if (activeJob.status === GenerationJobStatus.Failed)
    {
      const errorText = activeJob.error?.message
        ?? (activeJob.error !== undefined ? t(GenerationService.getErrorCodeTranslationKey(activeJob.error.code)) : t("generation.status.failed"));
      return (
        <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
          <GenerationStatusPill status={activeJob.status}/>
          <Text size="xs" c="red" truncate="end">
            {errorText}
          </Text>
        </Group>
      );
    }

    return (
      <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
        <GenerationStatusPill status={activeJob.status}/>
        <Text size="xs" c="dimmed" truncate="end">
          {activeJob.error?.message ?? t("generation.stage.cancelledMessage")}
        </Text>
      </Group>
    );
  }, [ activeJob, outputImageSummaries, handleOpenInDesk, t ]);

  if (isLoadingModels === true)
  {
    return <LoadingView visible/>;
  }

  if (compatibleModels.length === 0)
  {
    const hasSeedImages = seedImages.length > 0;
    return (
      <EmptyStateBox
        icon={<IconSparkles size={Common.IconLargeSize} stroke={Common.IconStrokeSize}/>}
        title={hasSeedImages === true ? t("generation.modal.noCompatibleModelsTitle") : t("generation.noModelsTitle")}
        description={
          hasSeedImages === true
            ? t("generation.modal.noCompatibleModelsDescription", { count: seedImages.length })
            : t("generation.noModelsDescription")
        }
      />
    );
  }

  return (
    <GenerationComposer
      models={compatibleModels}
      extensionsById={extensionsById}
      isSubmitting={createJobMutation.isPending}
      isGenerating={isGenerating}
      submitErrorMessage={submitErrorMessage}
      seedImages={seedImages}
      initialJob={initialJob}
      initialModel={initialModel}
      initialTargetRepositoryId={initialTargetRepositoryId}
      footerLeftSection={footerLeftSection}
      onDismissSubmitError={() => setSubmitErrorMessage(undefined)}
      onSubmit={handleSubmit}
    />
  );
}
