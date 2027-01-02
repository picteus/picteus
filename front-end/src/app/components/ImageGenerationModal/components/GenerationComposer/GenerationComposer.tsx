import { type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Divider,
  Fieldset,
  Group,
  Input,
  NumberInput,
  SegmentedControl,
  Stack,
  Text
} from "@mantine/core";
import { IconAlertTriangle, IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  AiModelImageGenerationSpecification,
  AiModelModality,
  AssetKind,
  CreateGenerationJob,
  Extension,
  ExtensionAiModel,
  GenerationInputSlot
} from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { useImageSummariesByIds, useRepositories } from "app/hooks";
import { type GenerationInitialConfigurationType, GenerationService, StorageService } from "app/services";
import Common from "../../../Common/Common.ts";
import ErrorAlert from "../../../ErrorAlert/ErrorAlert.tsx";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";
import ModalActions from "../../../ModalActions/ModalActions.tsx";
import RepositorySelect from "../../../RepositorySelect/RepositorySelect.tsx";
import RjsfForm from "../../../RjsfForm/RjsfForm.tsx";
import { type ImageGenerationInitialModelType } from "../../ImageGenerationModal.tsx";
import AiModelSelect from "../AiModelSelect/AiModelSelect.tsx";
import { GenerationInputSlots } from "./components";
import {
  areModalitiesSlotInferable,
  areParameterSectionsValid,
  buildInitialParameterSectionsData,
  buildInitialParameterSectionsValidity,
  buildInitialSlotImageIds,
  buildInitialSlotImageIdsFromJob,
  carryOverParametersByRole,
  EMPTY_SEED_IMAGES,
  type ExtractedRjsfSchemaType,
  inferGenerationModality,
  mergeParameterSectionsData,
  type ParameterSectionKeyType,
  type ParameterSectionsDataType,
  type ParameterSectionsValidityType,
  type PartitionedParametersSchemaType,
  partitionParametersSchema,
  resolveInitialOutputCount,
  resolveInitialOutputFormat,
  resolveInitialParameters
} from "./generationComposerUtils.ts";


const OUTPUT_FORMAT_DEFAULT_VALUE = "";

type GenerationComposerPropsType =
  {
    readonly models: readonly ExtensionAiModel[];
    readonly extensionsById: ReadonlyMap<string, Extension>;
    readonly isSubmitting: boolean;
    readonly isGenerating?: boolean;
    readonly submitErrorMessage?: string;
    readonly seedImages?: readonly ImageOrSummary[];
    readonly initialJob?: GenerationInitialConfigurationType;
    readonly initialModel?: ImageGenerationInitialModelType;
    readonly initialTargetRepositoryId?: string;
    readonly footerLeftSection?: ReactNode;
    readonly onDismissSubmitError: () => void;
    readonly onSubmit: (request: CreateGenerationJob) => Promise<void>;
  };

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

  const storedLastModelKey = useMemo<string | null>(
    () => StorageService.getLastGenerationAiModelKey(),
    []
  );
  const initialModelKey = initialJob !== undefined
    ? GenerationService.getModelKey(initialJob.extensionId, initialJob.aiModelTechnicalId)
    : (requestedInitialModel !== undefined
      ? GenerationService.getModelKey(requestedInitialModel.extensionId, requestedInitialModel.technicalId)
      : storedLastModelKey);
  const isInitialModelAvailable = initialModelKey !== null && modelsByKey.has(initialModelKey) === true;
  const isInitialModelUnavailable = initialJob !== undefined && initialModelKey !== null && isInitialModelAvailable === false;
  const initialModel = isInitialModelAvailable === true && initialModelKey !== null
    ? modelsByKey.get(initialModelKey)
    : models[0];
  const initialSpecification = initialModel?.specifications?.imageGeneration;

  const initialParameters = useMemo<Readonly<Record<string, unknown>>>(
    () => resolveInitialParameters(initialSpecification, initialJob, isInitialModelAvailable),
    [ initialSpecification, initialJob, isInitialModelAvailable ]
  );

  const [ selectedModelKey, setSelectedModelKey ] = useState<string | null>(initialModelKey);
  const [ selectedModality, setSelectedModality ] = useState<AiModelModality | null>(
    initialJob !== undefined && isInitialModelAvailable === true && initialJob.modality !== undefined ? initialJob.modality : null
  );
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
  const initialPartitionedParametersSchema = useMemo<PartitionedParametersSchemaType | undefined>(
    () => partitionParametersSchema(initialSpecification?.parameters as Record<string, unknown> | undefined),
    [ initialSpecification ]
  );

  const [ targetRepositoryId, setTargetRepositoryId ] = useState<string | null>(
    initialJob?.targetRepositoryId ?? initialTargetRepositoryId ?? null
  );
  const [ sectionParametersData, setSectionParametersData ] = useState<ParameterSectionsDataType>(() =>
    buildInitialParameterSectionsData(initialParameters, initialPartitionedParametersSchema)
  );
  const [ rjsfInitialFormData, setRjsfInitialFormData ] = useState<Readonly<Record<string, unknown>>>(initialParameters);
  const [ sectionParametersValid, setSectionParametersValid ] = useState<ParameterSectionsValidityType>(
    buildInitialParameterSectionsValidity
  );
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

  const partitionedParametersSchema = useMemo<PartitionedParametersSchemaType | undefined>(() =>
    partitionParametersSchema(specification?.parameters as Record<string, unknown> | undefined),
  [ specification ]);

  const mergedParametersData = useMemo<Record<string, unknown>>(
    () => mergeParameterSectionsData(partitionedParametersSchema, sectionParametersData),
    [ partitionedParametersSchema, sectionParametersData ]
  );

  const isParametersValid = areParameterSectionsValid(partitionedParametersSchema, sectionParametersValid);

  const parametersDataRef = useRef<Record<string, unknown>>(mergedParametersData);
  parametersDataRef.current = mergedParametersData;

  const handleModelChange = useCallback((nextModelKey: string | null): void =>
  {
    if (nextModelKey === effectiveModelKey)
    {
      return;
    }
    const nextModel = nextModelKey !== null ? modelsByKey.get(nextModelKey) : undefined;
    const nextSpecification = nextModel?.specifications?.imageGeneration;
    const carriedOverParameters = carryOverParametersByRole(
      specification?.parameters as Record<string, unknown> | undefined,
      nextSpecification?.parameters as Record<string, unknown> | undefined,
      parametersDataRef.current
    );
    const nextPartitionedSchema = partitionParametersSchema(nextSpecification?.parameters as Record<string, unknown> | undefined);
    setSelectedModelKey(nextModelKey);
    setSlotImageIds(buildInitialSlotImageIds(nextSpecification, seedImages));
    setMissingInitialInputCount(0);
    setOutputCount(1);
    setOutputFormat(null);
    setSectionParametersData(buildInitialParameterSectionsData(carriedOverParameters, nextPartitionedSchema));
    setRjsfInitialFormData(carriedOverParameters);
    setSectionParametersValid(buildInitialParameterSectionsValidity());
  }, [ effectiveModelKey, modelsByKey, specification, seedImages ]);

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

  const handleSectionParametersChange = useCallback((sectionKey: ParameterSectionKeyType, formData: object): void =>
  {
    setSectionParametersData(previous => ({
      ...previous,
      [sectionKey]: formData as Record<string, unknown>
    }));
  }, []);

  const handleSectionValidationChange = useCallback((sectionKey: ParameterSectionKeyType, isValid: boolean): void =>
  {
    setSectionParametersValid(previous => (
      previous[sectionKey] === isValid
        ? previous
        : { ...previous, [sectionKey]: isValid }
    ));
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
    for (const slot of specification.inputSlots ?? [])
    {
      const count = (slotImageIds[slot.id] ?? []).length;
      if (count < slot.minimumCount || count > slot.maximumCount)
      {
        return false;
      }
    }
    return !(partitionedParametersSchema !== undefined && isParametersValid === false);
  }, [
    selectedModel,
    specification,
    effectiveModality,
    isSubmitting,
    isGenerating,
    initialJobSlotImageIds,
    isResolvingInitialSlots,
    slotImageIds,
    partitionedParametersSchema,
    isParametersValid
  ]);

  const handleSubmit = useCallback(async (): Promise<void> =>
  {
    if (selectedModel === undefined || specification === undefined || effectiveModality === null)
    {
      return;
    }

    const inputSlots: GenerationInputSlot[] = [];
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

    const request: CreateGenerationJob = {
      extensionId: selectedModel.extensionId,
      aiModelTechnicalId: selectedModel.technicalId,
      modality: effectiveModality,
      ...(outputFormat !== null ? { outputFormat } : {}),
      ...(outputCount > 1 ? { outputCount } : {}),
      ...(inputSlots.length > 0 ? { inputSlots } : {}),
      ...(targetRepositoryId !== null ? { targetRepositoryId } : {}),
      ...(partitionedParametersSchema !== undefined ? { parameters: mergedParametersData } : {})
    };

    StorageService.setLastGenerationAiModelKey(
      GenerationService.getModelKey(selectedModel.extensionId, selectedModel.technicalId)
    );
    await onSubmit(request);
  }, [
    selectedModel,
    specification,
    effectiveModality,
    slotImageIds,
    outputFormat,
    outputCount,
    targetRepositoryId,
    partitionedParametersSchema,
    mergedParametersData,
    onSubmit
  ]);

  const maximumOutputCount = specification?.output?.maximumCount ?? 1;
  const outputFormats = specification?.output?.formats ?? [];
  const declaredInputSlots = specification?.inputSlots ?? [];
  const requiredInputSlots = declaredInputSlots.filter(slot => slot.minimumCount > 0);
  const optionalInputSlots = declaredInputSlots.filter(slot => slot.minimumCount <= 0);
  const hasOutputControls = maximumOutputCount > 1 || outputFormats.length > 0;
  const dimensionsGroup = partitionedParametersSchema?.dimensionsGroup;
  const hasRequiredDimensionsSection = dimensionsGroup !== undefined && dimensionsGroup.isRequiredGroup === true;
  const hasOptionalDimensionsSection = dimensionsGroup !== undefined && dimensionsGroup.isRequiredGroup === false;
  const hasRequiredInputs =
    requiredInputSlots.length > 0
    || partitionedParametersSchema?.requiredSection !== undefined
    || hasRequiredDimensionsSection === true;
  const hasOptionalInputs =
    optionalInputSlots.length > 0
    || hasOutputControls === true
    || hasOptionalDimensionsSection === true
    || partitionedParametersSchema?.optionalSection !== undefined;

  function renderParameterSection(
    sectionKey: ParameterSectionKeyType,
    section: ExtractedRjsfSchemaType | undefined
  ): ReactElement | null
  {
    if (section === undefined || effectiveModelKey === null)
    {
      return null;
    }
    return (
      <RjsfForm
        key={`${effectiveModelKey}-${sectionKey}`}
        initialFormData={rjsfInitialFormData}
        schema={section.schema}
        uiSchema={section.uiSchema}
        autoFocus={false}
        onChange={formData => handleSectionParametersChange(sectionKey, formData)}
        onValidationChange={isValid => handleSectionValidationChange(sectionKey, isValid)}
      />
    );
  }

  function renderDimensionsSection(): ReactElement | null
  {
    if (dimensionsGroup === undefined || effectiveModelKey === null)
    {
      return null;
    }
    return (
      <Fieldset
        legend={
          <Text component="span" size="sm" fw={500}>
            {t("generation.composer.dimensionsSectionTitle")}
          </Text>
        }
        radius="md"
      >
        <Stack gap="sm">
          {renderParameterSection("framing", dimensionsGroup.framingSection)}
          {renderParameterSection("pixelDimensions", dimensionsGroup.pixelDimensionsSection)}
        </Stack>
      </Fieldset>
    );
  }

  return (
    <Stack h="100%" flex={1} mih={0} gap={0}>
      <Stack gap="xs" pb="md" style={{ flexShrink: 0 }}>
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
            onChange={handleModelChange}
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

      <Divider style={{ flexShrink: 0 }}/>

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

          <GenerationInputSlots
            slots={requiredInputSlots}
            slotImageIds={slotImageIds}
            onSlotChange={handleSlotChange}
          />

          {renderParameterSection("required", partitionedParametersSchema?.requiredSection)}

          {hasRequiredDimensionsSection === true && renderDimensionsSection()}

          {hasOptionalInputs === true && (
            <Stack gap="md">
              {hasRequiredInputs === true && (
                <Divider label={t("generation.composer.optionalSectionTitle")} labelPosition="left"/>
              )}

              <GenerationInputSlots
                slots={optionalInputSlots}
                slotImageIds={slotImageIds}
                onSlotChange={handleSlotChange}
              />

              {hasOptionalDimensionsSection === true && renderDimensionsSection()}

              {hasOutputControls === true && (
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
                    <Input.Wrapper label={t("generation.composer.outputFormatLabel")}>
                      <Box mt={4}>
                        <SegmentedControl
                          size="xs"
                          data={[
                            { value: OUTPUT_FORMAT_DEFAULT_VALUE, label: t("generation.composer.outputFormatPlaceholder") },
                            ...outputFormats.map(format => ({ value: format, label: format }))
                          ]}
                          value={outputFormat ?? OUTPUT_FORMAT_DEFAULT_VALUE}
                          onChange={value => setOutputFormat(value === OUTPUT_FORMAT_DEFAULT_VALUE ? null : value)}
                        />
                      </Box>
                    </Input.Wrapper>
                  )}
                </Group>
              )}

              {renderParameterSection("optional", partitionedParametersSchema?.optionalSection)}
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
