import { type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Divider,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea
} from "@mantine/core";
import { IconAlertTriangle, IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { GenerationParameterRole } from "@picteus/shared-core";
import {
  AiModelGenerationInputSlot,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AssetKind,
  CreateGenerationJob,
  Extension,
  ExtensionAiModel,
  GenerationInputSlotRole,
  GenerationJob,
  GenerationJobInputSlot
} from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { useImageSummariesByIds, useRepositories } from "app/hooks";
import { GenerationService } from "app/services";
import Common from "../../../Common/Common.ts";
import ErrorAlert from "../../../ErrorAlert/ErrorAlert.tsx";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";
import ImagePickerField from "../../../ImagePickerField/ImagePickerField.tsx";
import ModalActions from "../../../ModalActions/ModalActions.tsx";
import RepositorySelect from "../../../RepositorySelect/RepositorySelect.tsx";
import RjsfForm, { extractParameterRoles, extractSchemaAndUiSchema } from "../../../RjsfForm/RjsfForm.tsx";
import { type ImageGenerationInitialModelType } from "../../ImageGenerationModal.tsx";
import AiModelSelect from "../AiModelSelect/AiModelSelect.tsx";


const EMPTY_INITIAL_PARAMETERS: Readonly<Record<string, unknown>> = {};
const EMPTY_SEED_IMAGES: readonly ImageOrSummary[] = [];

const SLOT_INFERABLE_MODALITIES: ReadonlySet<AiModelModality> = new Set<AiModelModality>(
  [
    AiModelModality.ImageGeneration,
    AiModelModality.ImageEditing,
    AiModelModality.ImageInpainting
  ]
);

function isRecord(value: unknown): value is Record<string, unknown>
{
  return value !== null && typeof value === "object" && Array.isArray(value) === false;
}

function isCarriedOverValueCompatible(value: unknown, targetPropertySchema: unknown): boolean
{
  if (isRecord(targetPropertySchema) === false)
  {
    return false;
  }
  if (Array.isArray(targetPropertySchema.enum) === true && targetPropertySchema.enum.includes(value) === false)
  {
    return false;
  }
  const expectedType = targetPropertySchema.type;
  if (expectedType === "string" && typeof value !== "string")
  {
    return false;
  }
  if (expectedType === "boolean" && typeof value !== "boolean")
  {
    return false;
  }
  if (expectedType === "integer" && (typeof value !== "number" || Number.isInteger(value) === false))
  {
    return false;
  }
  if (expectedType === "number" && typeof value !== "number")
  {
    return false;
  }
  if (typeof value === "number")
  {
    if (typeof targetPropertySchema.minimum === "number" && value < targetPropertySchema.minimum)
    {
      return false;
    }
    if (typeof targetPropertySchema.maximum === "number" && value > targetPropertySchema.maximum)
    {
      return false;
    }
  }
  return true;
}

function carryOverParametersByRole(
  previousParametersSchema: Record<string, unknown> | undefined,
  nextParametersSchema: Record<string, unknown> | undefined,
  previousValues: Record<string, unknown>
): Record<string, unknown>
{
  if (previousParametersSchema === undefined || nextParametersSchema === undefined)
  {
    return {};
  }
  const previousRoles = extractParameterRoles(previousParametersSchema);
  const nextRoles = extractParameterRoles(nextParametersSchema);
  if (previousRoles.size === 0 || nextRoles.size === 0)
  {
    return {};
  }

  const valuesByRole = new Map<GenerationParameterRole, unknown>();
  for (const [ propertyName, role ] of previousRoles.entries())
  {
    const value = previousValues[propertyName];
    if (value !== undefined)
    {
      valuesByRole.set(role, value);
    }
  }

  const nextProperties = nextParametersSchema.properties;
  if (isRecord(nextProperties) === false)
  {
    return {};
  }

  const carriedOver: Record<string, unknown> = {};
  for (const [ propertyName, role ] of nextRoles.entries())
  {
    if (valuesByRole.has(role) === false)
    {
      continue;
    }
    const candidateValue = valuesByRole.get(role);
    const targetPropertySchema = nextProperties[propertyName];
    if (isCarriedOverValueCompatible(candidateValue, targetPropertySchema) === true)
    {
      carriedOver[propertyName] = candidateValue;
    }
  }
  return carriedOver;
}

type GenerationComposerPropsType =
  {
    readonly models: readonly ExtensionAiModel[];
    readonly extensionsById: ReadonlyMap<string, Extension>;
    readonly isSubmitting: boolean;
    readonly isGenerating?: boolean;
    readonly submitErrorMessage?: string;
    readonly seedImages?: readonly ImageOrSummary[];
    readonly initialJob?: GenerationJob;
    readonly initialModel?: ImageGenerationInitialModelType;
    readonly initialTargetRepositoryId?: string;
    readonly footerLeftSection?: ReactNode;
    readonly onDismissSubmitError: () => void;
    readonly onSubmit: (request: CreateGenerationJob) => Promise<void>;
  };

function buildInitialSlotImageIds(
  specification: AiModelImageGenerationSpecification | undefined,
  seedImages: readonly ImageOrSummary[]
): Record<string, string[]>
{
  const preferredSlot = GenerationService.findPreferredSeedSlot(specification, seedImages);
  if (preferredSlot === undefined)
  {
    return {};
  }
  return {
    [preferredSlot.id]: seedImages.slice(0, preferredSlot.maximumCount).map(image => image.id)
  };
}

function areModalitiesSlotInferable(modalities: readonly AiModelModality[]): boolean
{
  return modalities.length > 0 && modalities.every(modality => SLOT_INFERABLE_MODALITIES.has(modality) === true);
}

function inferGenerationModality(
  modalities: readonly AiModelModality[],
  inputSlots: readonly AiModelGenerationInputSlot[] | undefined,
  slotImageIds: Readonly<Record<string, readonly string[]>>
): AiModelModality | null
{
  if (modalities.length === 0)
  {
    return null;
  }

  let hasMaskImage = false;
  let hasSourceOrReferenceImage = false;
  for (const slot of inputSlots ?? [])
  {
    if ((slotImageIds[slot.id]?.length ?? 0) === 0)
    {
      continue;
    }
    if (slot.role === GenerationInputSlotRole.Mask)
    {
      hasMaskImage = true;
    }
    else if (slot.role === GenerationInputSlotRole.Source || slot.role === GenerationInputSlotRole.Reference)
    {
      hasSourceOrReferenceImage = true;
    }
  }

  if (hasMaskImage === true && modalities.includes(AiModelModality.ImageInpainting) === true)
  {
    return AiModelModality.ImageInpainting;
  }
  if (hasSourceOrReferenceImage === true && modalities.includes(AiModelModality.ImageEditing) === true)
  {
    return AiModelModality.ImageEditing;
  }
  if (modalities.includes(AiModelModality.ImageGeneration) === true)
  {
    return AiModelModality.ImageGeneration;
  }
  return modalities[0];
}

function buildInitialSlotImageIdsFromJob(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationJob
): Record<string, string[]>
{
  const result: Record<string, string[]> = {};
  const declaredSlotsById = new Map(
    (specification?.inputSlots ?? []).map(slot => [ slot.id, slot ])
  );

  for (const jobSlot of initialJob.inputSlots ?? [])
  {
    const declaredSlot = declaredSlotsById.get(jobSlot.slotId);
    if (declaredSlot === undefined)
    {
      continue;
    }
    const imageIds = jobSlot.assets
      .filter(asset => asset.kind === AssetKind.Image)
      .map(asset => asset.id)
      .slice(0, declaredSlot.maximumCount);
    if (imageIds.length > 0)
    {
      result[declaredSlot.id] = imageIds;
    }
  }
  return result;
}

function resolveInitialOutputCount(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationJob | undefined,
  isInitialModelAvailable: boolean
): number
{
  if (initialJob === undefined || isInitialModelAvailable === false)
  {
    return 1;
  }
  const maximumOutputCount = specification?.output?.maximumCount ?? 1;
  return Math.min(Math.max(1, initialJob.outputCount), maximumOutputCount);
}

function resolveInitialOutputFormat(
  specification: AiModelImageGenerationSpecification | undefined,
  initialJob: GenerationJob | undefined,
  isInitialModelAvailable: boolean
): string | null
{
  if (initialJob === undefined || isInitialModelAvailable === false || initialJob.outputFormat === undefined)
  {
    return null;
  }
  const supportedFormats = specification?.output?.formats ?? [];
  return supportedFormats.some(format => format === initialJob.outputFormat) === true ? initialJob.outputFormat : null;
}

export default function GenerationComposer({
  models,
  extensionsById,
  isSubmitting,
  isGenerating = false,
  submitErrorMessage,
  seedImages = EMPTY_SEED_IMAGES,
  initialJob,
  initialModel: requestedInitialModel,
  initialTargetRepositoryId,
  footerLeftSection,
  onDismissSubmitError,
  onSubmit
}: GenerationComposerPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: repositories = [], isLoading: isLoadingRepositories } = useRepositories();

  const modelsByKey = useMemo<Map<string, ExtensionAiModel>>(() =>
  {
    const map = new Map<string, ExtensionAiModel>();
    for (const model of models)
    {
      map.set(GenerationService.getModelKey(model.extensionId, model.technicalId), model);
    }
    return map;
  }, [ models ]);

  const initialModelKey = initialJob !== undefined
    ? GenerationService.getModelKey(initialJob.extensionId, initialJob.aiModelTechnicalId)
    : (requestedInitialModel !== undefined
      ? GenerationService.getModelKey(requestedInitialModel.extensionId, requestedInitialModel.technicalId)
      : null);
  const isInitialModelAvailable = initialModelKey !== null && modelsByKey.has(initialModelKey) === true;
  const isInitialModelUnavailable = initialJob !== undefined && initialModelKey !== null && isInitialModelAvailable === false;
  const initialModel = isInitialModelAvailable === true && initialModelKey !== null
    ? modelsByKey.get(initialModelKey)
    : models[0];
  const initialSpecification = initialModel?.specifications?.imageGeneration;

  const initialParameters = useMemo<Readonly<Record<string, unknown>>>(() =>
  {
    if (initialJob !== undefined && isInitialModelAvailable === true && initialJob.parameters !== undefined)
    {
      return initialJob.parameters as Record<string, unknown>;
    }
    return EMPTY_INITIAL_PARAMETERS;
  }, [ initialJob, isInitialModelAvailable ]);

  const [ selectedModelKey, setSelectedModelKey ] = useState<string | null>(initialModelKey);
  const [ selectedModality, setSelectedModality ] = useState<AiModelModality | null>(
    initialJob !== undefined && isInitialModelAvailable === true ? initialJob.modality : null
  );
  const [ prompt, setPrompt ] = useState<string>(initialJob?.prompt ?? "");
  const [ slotImageIds, setSlotImageIds ] = useState<Record<string, string[]>>(() =>
  {
    if (initialJob !== undefined && isInitialModelAvailable === true)
    {
      return buildInitialSlotImageIdsFromJob(initialSpecification, initialJob);
    }
    return buildInitialSlotImageIds(initialSpecification, seedImages);
  });
  const [ outputCount, setOutputCount ] = useState<number>(() =>
    resolveInitialOutputCount(initialSpecification, initialJob, isInitialModelAvailable)
  );
  const [ outputFormat, setOutputFormat ] = useState<string | null>(() =>
    resolveInitialOutputFormat(initialSpecification, initialJob, isInitialModelAvailable)
  );
  const [ targetRepositoryId, setTargetRepositoryId ] = useState<string | null>(
    initialJob?.targetRepositoryId ?? initialTargetRepositoryId ?? null
  );
  const [ parametersData, setParametersData ] = useState<Record<string, unknown>>(() =>
    ({ ...initialParameters })
  );
  const [ isParametersValid, setIsParametersValid ] = useState<boolean>(true);
  const [ missingInitialInputCount, setMissingInitialInputCount ] = useState<number>(0);

  const initialJobSlotImageIds = useMemo<string[]>(() =>
  {
    if (initialJob === undefined || isInitialModelAvailable === false)
    {
      return [];
    }
    const uniqueIds = new Set<string>();
    const initialSlots = buildInitialSlotImageIdsFromJob(initialSpecification, initialJob);
    for (const ids of Object.values(initialSlots))
    {
      for (const imageId of ids)
      {
        uniqueIds.add(imageId);
      }
    }
    return [ ...uniqueIds ];
  }, [ initialJob, isInitialModelAvailable, initialSpecification ]);

  const {
    summaries: resolvedInitialSlotSummaries,
    isLoading: isResolvingInitialSlots
  } = useImageSummariesByIds(initialJobSlotImageIds, {
    scope: "generationComposerInitialSlots"
  });
  const hasReconciledInitialSlotsRef = useRef<boolean>(false);

  const effectiveModelKey = useMemo<string | null>(() =>
  {
    if (selectedModelKey !== null && modelsByKey.has(selectedModelKey) === true)
    {
      return selectedModelKey;
    }
    if (models.length > 0)
    {
      return GenerationService.getModelKey(models[0].extensionId, models[0].technicalId);
    }
    return null;
  }, [ selectedModelKey, modelsByKey, models ]);

  const selectedModel = effectiveModelKey !== null ? modelsByKey.get(effectiveModelKey) : undefined;
  const specification: AiModelImageGenerationSpecification | undefined = selectedModel?.specifications?.imageGeneration;

  const modelModalities = useMemo<AiModelModality[]>(() =>
  {
    if (selectedModel === undefined)
    {
      return [];
    }
    return selectedModel.modalities.filter(GenerationService.isGenerationModality);
  }, [ selectedModel ]);

  const shouldShowModalitySwitch = useMemo<boolean>(
    () => modelModalities.length > 1 && areModalitiesSlotInferable(modelModalities) === false,
    [ modelModalities ]
  );

  const effectiveModality: AiModelModality | null = useMemo(() =>
  {
    if (shouldShowModalitySwitch === false)
    {
      return inferGenerationModality(modelModalities, specification?.inputSlots, slotImageIds);
    }
    if (selectedModality !== null && modelModalities.includes(selectedModality) === true)
    {
      return selectedModality;
    }
    return modelModalities[0] ?? null;
  }, [ shouldShowModalitySwitch, modelModalities, specification, slotImageIds, selectedModality ]);

  const extractedParametersSchema = useMemo(() =>
  {
    if (specification?.parameters === undefined)
    {
      return undefined;
    }
    return extractSchemaAndUiSchema(specification.parameters);
  }, [ specification ]);

  const previousModelKeyRef = useRef<string | null>(effectiveModelKey);
  const previousSpecificationRef = useRef<AiModelImageGenerationSpecification | undefined>(specification);
  const parametersDataRef = useRef<Record<string, unknown>>(parametersData);
  parametersDataRef.current = parametersData;

  // We reset model-specific controls only when the user actively switches to a different model, carrying over compatible values sharing the same ui.role
  useEffect(() =>
  {
    if (previousModelKeyRef.current === effectiveModelKey)
    {
      return;
    }
    const previousSpecification = previousSpecificationRef.current;
    previousModelKeyRef.current = effectiveModelKey;
    previousSpecificationRef.current = specification;
    setSlotImageIds(buildInitialSlotImageIds(specification, seedImages));
    setMissingInitialInputCount(0);
    setOutputCount(1);
    setOutputFormat(null);
    setParametersData(carryOverParametersByRole(
      previousSpecification?.parameters as Record<string, unknown> | undefined,
      specification?.parameters as Record<string, unknown> | undefined,
      parametersDataRef.current
    ));
    setIsParametersValid(true);
  }, [ effectiveModelKey, specification, seedImages ]);

  // We clear a pre-populated target repository if it no longer exists once repositories finish loading
  useEffect(() =>
  {
    if (
      isLoadingRepositories === false
      && targetRepositoryId !== null
      && repositories.some(repository => repository.id === targetRepositoryId) === false
    )
    {
      setTargetRepositoryId(null);
    }
  }, [ isLoadingRepositories, repositories, targetRepositoryId ]);

  // We prune any missing initial input-slot image IDs once they finish resolving so invalid asset IDs are never submitted
  useEffect(() =>
  {
    if (
      initialJobSlotImageIds.length === 0
      || isResolvingInitialSlots === true
      || hasReconciledInitialSlotsRef.current === true
    )
    {
      return;
    }
    hasReconciledInitialSlotsRef.current = true;
    const resolvedIdSet = new Set<string>(resolvedInitialSlotSummaries.map(summary => summary.id));
    const missingCount = initialJobSlotImageIds.filter(imageId => resolvedIdSet.has(imageId) === false).length;
    if (missingCount > 0)
    {
      setSlotImageIds(previous =>
      {
        const nextSlots: Record<string, string[]> = {};
        for (const [ slotId, imageIds ] of Object.entries(previous))
        {
          nextSlots[slotId] = imageIds.filter(imageId => resolvedIdSet.has(imageId) === true);
        }
        return nextSlots;
      });
      setMissingInitialInputCount(missingCount);
    }
  }, [ initialJobSlotImageIds, isResolvingInitialSlots, resolvedInitialSlotSummaries ]);

  const handleSlotChange = useCallback((slotId: string, maximumCount: number, imageIds: string[]): void =>
  {
    setSlotImageIds(previous => ({
      ...previous,
      [slotId]: imageIds.slice(0, maximumCount)
    }));
  }, []);

  const handleParametersChange = useCallback((formData: object): void =>
  {
    setParametersData(formData as Record<string, unknown>);
  }, []);

  const canSubmit = useMemo<boolean>(() =>
  {
    if (
      selectedModel === undefined
      || specification === undefined
      || effectiveModality === null
      || isSubmitting === true
      || isGenerating === true
      || (initialJobSlotImageIds.length > 0 && isResolvingInitialSlots === true)
    )
    {
      return false;
    }
    if (specification.prompt?.required === true && prompt.trim().length === 0)
    {
      return false;
    }
    for (const slot of specification.inputSlots ?? [])
    {
      const count = (slotImageIds[slot.id] ?? []).length;
      if (count < slot.minimumCount || count > slot.maximumCount)
      {
        return false;
      }
    }
    return !(extractedParametersSchema !== undefined && isParametersValid === false);
  }, [
    selectedModel,
    specification,
    effectiveModality,
    isSubmitting,
    isGenerating,
    initialJobSlotImageIds,
    isResolvingInitialSlots,
    prompt,
    slotImageIds,
    extractedParametersSchema,
    isParametersValid
  ]);

  const handleSubmit = useCallback(async (): Promise<void> =>
  {
    if (selectedModel === undefined || specification === undefined || effectiveModality === null)
    {
      return;
    }

    const inputSlots: GenerationJobInputSlot[] = [];
    for (const slot of specification.inputSlots ?? [])
    {
      const imageIds = slotImageIds[slot.id] ?? [];
      if (imageIds.length > 0)
      {
        inputSlots.push({
          slotId: slot.id,
          assets: imageIds.map(imageId => ({ kind: AssetKind.Image, id: imageId }))
        });
      }
    }

    const trimmedPrompt = prompt.trim();
    const request: CreateGenerationJob = {
      extensionId: selectedModel.extensionId,
      aiModelTechnicalId: selectedModel.technicalId,
      modality: effectiveModality,
      ...(specification.prompt !== undefined && trimmedPrompt.length > 0 ? { prompt: trimmedPrompt } : {}),
      ...(outputFormat !== null ? { outputFormat } : {}),
      ...(outputCount > 1 ? { outputCount } : {}),
      ...(inputSlots.length > 0 ? { inputSlots } : {}),
      ...(targetRepositoryId !== null ? { targetRepositoryId } : {}),
      ...(extractedParametersSchema !== undefined ? { parameters: parametersData } : {})
    };

    await onSubmit(request);
  }, [
    selectedModel,
    specification,
    effectiveModality,
    slotImageIds,
    prompt,
    outputFormat,
    outputCount,
    targetRepositoryId,
    extractedParametersSchema,
    parametersData,
    onSubmit
  ]);

  const maximumOutputCount = specification?.output?.maximumCount ?? 1;
  const outputFormats = specification?.output?.formats ?? [];

  const rjsfInitialFormData = effectiveModelKey === initialModelKey && isInitialModelAvailable === true
    ? initialParameters
    : EMPTY_INITIAL_PARAMETERS;

  return (
    <Stack h="100%" flex={1} mih={0} gap={0}>
      <Stack gap="xs" pb="md">
        {isInitialModelUnavailable === true && initialJob !== undefined && (
          <Alert
            color="orange"
            variant="light"
            icon={<IconAlertTriangle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
          >
            {t("generation.composer.unavailableModelWarning", { modelName: initialJob.aiModelName })}
          </Alert>
        )}
        <Group grow align="flex-start" gap="sm">
          <AiModelSelect
            label={t("generation.composer.modelLabel")}
            placeholder={t("generation.composer.modelPlaceholder")}
            models={models}
            extensionsById={extensionsById}
            value={effectiveModelKey}
            onChange={setSelectedModelKey}
          />
          <RepositorySelect
            label={t("generation.composer.targetRepositoryLabel")}
            placeholder={t("generation.composer.targetRepositoryPlaceholder")}
            value={targetRepositoryId}
            onChange={setTargetRepositoryId}
          />
        </Group>
        {selectedModel?.comment !== undefined && selectedModel.comment.length > 0 && (
          <Text size="xs" c="dimmed">
            {selectedModel.comment}
          </Text>
        )}
      </Stack>

      <Divider/>

      <FlexScrollArea mr="calc(var(--mantine-spacing-md) * -1)">
        <Stack gap="md" py="md" pr="md">
          {submitErrorMessage !== undefined && (
            <ErrorAlert
              title={t("generation.errors.submitFailed")}
              message={submitErrorMessage}
              onClose={onDismissSubmitError}
            />
          )}

          {missingInitialInputCount > 0 && (
            <Alert
              color="orange"
              variant="light"
              withCloseButton
              icon={<IconAlertTriangle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
              onClose={() => setMissingInitialInputCount(0)}
            >
              {t("generation.composer.missingInputImagesWarning", { count: missingInitialInputCount })}
            </Alert>
          )}

          {shouldShowModalitySwitch === true && effectiveModality !== null && (
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                {t("generation.composer.modalityLabel")}
              </Text>
              <SegmentedControl
                fullWidth
                size="xs"
                value={effectiveModality}
                onChange={value => setSelectedModality(value as AiModelModality)}
                data={modelModalities.map(modality => ({
                  value: modality,
                  label: t(GenerationService.getModalityTranslationKey(modality))
                }))}
              />
            </Stack>
          )}

          {specification?.prompt !== undefined && (
            <Textarea
              label={t("generation.composer.promptLabel")}
              placeholder={t("generation.composer.promptPlaceholder")}
              required={specification.prompt.required}
              maxLength={specification.prompt.maximumLength}
              autosize
              minRows={3}
              maxRows={8}
              value={prompt}
              onChange={event => setPrompt(event.currentTarget.value)}
            />
          )}

          {(specification?.inputSlots ?? []).map(slot => (
            <ImagePickerField
              key={slot.id}
              label={slot.label}
              description={slot.description}
              required={slot.minimumCount > 0}
              constraints={{
                countRange: { minimum: slot.minimumCount, maximum: slot.maximumCount },
                acceptedFormats: slot.acceptedAssets?.find(asset => asset.kind === AssetKind.Image)?.formats
              }}
              value={slotImageIds[slot.id] ?? []}
              onChange={imageIds => handleSlotChange(slot.id, slot.maximumCount, imageIds)}
            />
          ))}

          {(maximumOutputCount > 1 || outputFormats.length > 0) && (
            <Group grow align="flex-start" gap="sm">
              {maximumOutputCount > 1 && (
                <NumberInput
                  label={t("generation.composer.outputCountLabel")}
                  min={1}
                  max={maximumOutputCount}
                  allowDecimal={false}
                  value={outputCount}
                  onChange={value => setOutputCount(typeof value === "number" ? value : 1)}
                />
              )}
              {outputFormats.length > 0 && (
                <Select
                  label={t("generation.composer.outputFormatLabel")}
                  placeholder={t("generation.composer.outputFormatPlaceholder")}
                  clearable
                  data={outputFormats.map(format => ({ value: format, label: format }))}
                  value={outputFormat}
                  onChange={value => setOutputFormat(typeof value === "string" ? value : null)}
                />
              )}
            </Group>
          )}

          {extractedParametersSchema !== undefined && effectiveModelKey !== null && (
            <Stack gap="xs">
              <Divider label={t("generation.composer.parametersTitle")} labelPosition="left"/>
              <RjsfForm
                key={effectiveModelKey}
                initialFormData={rjsfInitialFormData}
                schema={extractedParametersSchema.schema}
                uiSchema={extractedParametersSchema.uiSchema}
                autoFocus={false}
                onChange={handleParametersChange}
                onValidationChange={setIsParametersValid}
              />
            </Stack>
          )}
        </Stack>
      </FlexScrollArea>

      <ModalActions leftSection={footerLeftSection} isBusy={isSubmitting}>
        <Button
          leftSection={<IconSparkles size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
          disabled={canSubmit === false}
          loading={isSubmitting === true || isGenerating === true}
          onClick={() => void handleSubmit()}
        >
          {t("generation.composer.generateButton")}
        </Button>
      </ModalActions>
    </Stack>
  );
}
