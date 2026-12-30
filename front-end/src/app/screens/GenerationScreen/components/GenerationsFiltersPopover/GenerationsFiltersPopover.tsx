import { type ReactElement, useMemo, useState } from "react";
import { Divider } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { AiModelModality, Extension, GenerationJobStatus } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import {
  AIModelIdentity,
  CatalogFilterEmptyState,
  CatalogFilterIconLabel,
  CatalogFilterOptionRow,
  CatalogFilterSection,
  CatalogFiltersPopover,
  CatalogFilterStatusDotLabel,
  ExtensionIcon,
  SearchInput
} from "app/components";


const SEARCH_INPUT_THRESHOLD = 4;

export type GenerationFilterExtensionOptionType =
  {
    readonly id: string;
    readonly name: string;
    readonly extension?: Extension;
    readonly count: number;
  };

export type GenerationFilterModelOptionType =
  {
    readonly technicalId: string;
    readonly name: string;
    readonly extensionId: string;
    readonly extension?: Extension;
    readonly count: number;
  };

type GenerationsFiltersPopoverPropsType =
  {
    readonly selectedStatuses: readonly GenerationJobStatus[];
    readonly selectedExtensionIds: readonly string[];
    readonly selectedAiModelTechnicalIds: readonly string[];
    readonly selectedModalities: readonly AiModelModality[];
    readonly statusCounts: Readonly<Record<GenerationJobStatus, number>>;
    readonly extensionOptions: readonly GenerationFilterExtensionOptionType[];
    readonly modelOptions: readonly GenerationFilterModelOptionType[];
    readonly modalityCounts: Readonly<Record<AiModelModality, number>>;
    readonly onToggleStatus: (status: GenerationJobStatus) => void;
    readonly onToggleExtension: (extensionId: string) => void;
    readonly onToggleModel: (technicalId: string) => void;
    readonly onToggleModality: (modality: AiModelModality) => void;
    readonly onClearAll: () => void;
  };

export default function GenerationsFiltersPopover({
  selectedStatuses,
  selectedExtensionIds,
  selectedAiModelTechnicalIds,
  selectedModalities,
  statusCounts,
  extensionOptions,
  modelOptions,
  modalityCounts,
  onToggleStatus,
  onToggleExtension,
  onToggleModel,
  onToggleModality,
  onClearAll
}: GenerationsFiltersPopoverPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ extensionSearch, setExtensionSearch ] = useState<string>("");
  const [ modelSearch, setModelSearch ] = useState<string>("");

  const activeGroupCount =
    (selectedStatuses.length > 0 ? 1 : 0)
    + (selectedExtensionIds.length > 0 ? 1 : 0)
    + (selectedAiModelTechnicalIds.length > 0 ? 1 : 0)
    + (selectedModalities.length > 0 ? 1 : 0);

  const visibleExtensions = useMemo<readonly GenerationFilterExtensionOptionType[]>(() =>
  {
    const normalized = extensionSearch.trim().toLowerCase();
    if (normalized.length === 0)
    {
      return extensionOptions;
    }
    return extensionOptions.filter(option =>
      option.name.toLowerCase().includes(normalized) === true
      || option.id.toLowerCase().includes(normalized) === true
    );
  }, [ extensionOptions, extensionSearch ]);

  const visibleModels = useMemo<readonly GenerationFilterModelOptionType[]>(() =>
  {
    const normalized = modelSearch.trim().toLowerCase();
    if (normalized.length === 0)
    {
      return modelOptions;
    }
    return modelOptions.filter(option =>
      option.name.toLowerCase().includes(normalized) === true
      || option.technicalId.toLowerCase().includes(normalized) === true
    );
  }, [ modelOptions, modelSearch ]);

  return (
    <CatalogFiltersPopover
      activeGroupCount={activeGroupCount}
      footerHint={t("generation.catalog.filters.footerHint")}
      onClearAll={onClearAll}
    >
      <CatalogFilterSection title={t("field.status")}>
        {GenerationService.allJobStatuses.map(status =>
        {
          const presentation = GenerationService.getJobStatusPresentation(status);
          return (
            <CatalogFilterOptionRow
              key={status}
              checked={selectedStatuses.includes(status)}
              onChange={() => onToggleStatus(status)}
              label={(
                <CatalogFilterStatusDotLabel
                  color={presentation.color}
                  label={t(presentation.labelKey)}
                />
              )}
              count={statusCounts[status] ?? 0}
            />
          );
        })}
      </CatalogFilterSection>

      {extensionOptions.length > 0 && (
        <>
          <Divider/>
          <CatalogFilterSection title={t("generation.catalog.filters.extensionHeading")}>
            {extensionOptions.length > SEARCH_INPUT_THRESHOLD && (
              <SearchInput
                size="sm"
                w="100%"
                placeholder={t("generation.catalog.filters.extensionSearchPlaceholder")}
                value={extensionSearch}
                onChange={setExtensionSearch}
              />
            )}
            {visibleExtensions.length === 0 ? (
              <CatalogFilterEmptyState
                message={t("generation.catalog.filters.noMatchingExtensions")}
                onClear={() => setExtensionSearch("")}
              />
            ) : visibleExtensions.map(option => (
              <CatalogFilterOptionRow
                key={option.id}
                checked={selectedExtensionIds.includes(option.id)}
                onChange={() => onToggleExtension(option.id)}
                label={(
                  <CatalogFilterIconLabel
                    icon={<ExtensionIcon idOrExtension={option.extension ?? option.id} size="xs"/>}
                    label={option.name}
                  />
                )}
                count={option.count}
              />
            ))}
          </CatalogFilterSection>
        </>
      )}

      <Divider/>

      <CatalogFilterSection title={t("generation.catalog.filters.modalityHeading")}>
        {GenerationService.generationModalities.map(modality => (
          <CatalogFilterOptionRow
            key={modality}
            checked={selectedModalities.includes(modality)}
            onChange={() => onToggleModality(modality)}
            label={t(GenerationService.getModalityTranslationKey(modality))}
            count={modalityCounts[modality] ?? 0}
          />
        ))}
      </CatalogFilterSection>

      {modelOptions.length > 0 && (
        <>
          <Divider/>
          <CatalogFilterSection title={t("generation.catalog.filters.modelHeading")}>
            {modelOptions.length > SEARCH_INPUT_THRESHOLD && (
              <SearchInput
                size="sm"
                w="100%"
                placeholder={t("generation.catalog.filters.modelSearchPlaceholder")}
                value={modelSearch}
                onChange={setModelSearch}
              />
            )}
            {visibleModels.length === 0 ? (
              <CatalogFilterEmptyState
                message={t("generation.catalog.filters.noMatchingModels")}
                onClear={() => setModelSearch("")}
              />
            ) : visibleModels.map(option => (
              <CatalogFilterOptionRow
                key={`${option.extensionId}::${option.technicalId}`}
                checked={selectedAiModelTechnicalIds.includes(option.technicalId)}
                onChange={() => onToggleModel(option.technicalId)}
                label={(
                  <AIModelIdentity
                    model={option}
                    extension={option.extension}
                    size="sm"
                    withExtensionIcon={selectedExtensionIds.length !== 1}
                    withTechnicalId={false}
                  />
                )}
                count={option.count}
              />
            ))}
          </CatalogFilterSection>
        </>
      )}
    </CatalogFiltersPopover>
  );
}
