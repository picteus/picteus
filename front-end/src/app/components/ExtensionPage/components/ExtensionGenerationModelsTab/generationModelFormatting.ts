import { TFunction } from "i18next";

import { GenerationParameterRole } from "@picteus/shared-core";
import { AiModelModality, ExtensionAiModel } from "@picteus/ws-client";

import { isPlainRecord } from "utils";
import { GenerationService } from "app/services";
import { extractParameterRoles } from "../../../RjsfForm/RjsfForm.tsx";


type ExtractedPromptMetadataType =
  {
    readonly key: string;
    readonly isRequired: boolean;
  };

function extractPrimaryPromptMetadata(parametersSchema: unknown): ExtractedPromptMetadataType | undefined
{
  if (isPlainRecord(parametersSchema) === false)
  {
    return undefined;
  }
  const requiredKeys = Array.isArray(parametersSchema.required) === true
    ? new Set<string>(parametersSchema.required.filter((entry): entry is string => typeof entry === "string"))
    : new Set<string>();

  for (const [ key, role ] of extractParameterRoles(parametersSchema).entries())
  {
    if (role === GenerationParameterRole.Prompt)
    {
      return {
        key,
        isRequired: requiredKeys.has(key)
      };
    }
  }
  return undefined;
}

function extractParameterLabels(parametersSchema: unknown, excludedKey?: string): string[]
{
  if (isPlainRecord(parametersSchema) === false)
  {
    return [];
  }
  const properties = parametersSchema.properties;
  if (isPlainRecord(properties) === false)
  {
    return [];
  }

  const labels: string[] = [];
  for (const [ key, definition ] of Object.entries(properties))
  {
    if (key === excludedKey)
    {
      continue;
    }
    if (isPlainRecord(definition) === true && typeof definition.title === "string" && definition.title.trim().length > 0)
    {
      labels.push(definition.title.trim());
    }
    else
    {
      labels.push(key);
    }
  }
  return labels;
}

function formatSlotSummary(
  slotLabel: string,
  minimumCount: number,
  maximumCount: number,
  t: TFunction
): string
{
  let countText: string;
  if (minimumCount === maximumCount)
  {
    countText = t("generation.composer.slotCountExactHint", { count: minimumCount });
  }
  else if (minimumCount === 0)
  {
    countText = t("generation.composer.slotCountUpToHint", { count: maximumCount });
  }
  else
  {
    countText = t("generation.composer.slotCountHint", { min: minimumCount, max: maximumCount });
  }
  return `${slotLabel} (${countText})`;
}

export function extractGenerationModelMetadata(
  model: ExtensionAiModel,
  t: TFunction
): string[]
{
  const specification = model.specifications?.imageGeneration;
  if (specification === undefined)
  {
    return [];
  }

  const parts: string[] = [];
  const promptMetadata = extractPrimaryPromptMetadata(specification.parameters);

  if (promptMetadata !== undefined)
  {
    parts.push(
      t(promptMetadata.isRequired === true
        ? "extensionPage.generationModels.promptRequired"
        : "extensionPage.generationModels.promptOptional")
    );
  }

  if (specification.inputSlots !== undefined && specification.inputSlots.length > 0)
  {
    const slotSummaries = specification.inputSlots.map(slot =>
      formatSlotSummary(slot.label, slot.minimumCount, slot.maximumCount, t)
    );
    parts.push(t("extensionPage.generationModels.inputsLabel", { inputs: slotSummaries.join(", ") }));
  }

  const output = specification.output;
  if (output !== undefined)
  {
    if (output.formats !== undefined && output.formats.length > 0)
    {
      parts.push(t("extensionPage.generationModels.formatsLabel", { formats: output.formats.join(", ") }));
    }
    if (output.maximumCount !== undefined && output.maximumCount > 1)
    {
      parts.push(t("extensionPage.generationModels.maxOutputsLabel", { count: output.maximumCount }));
    }
  }

  const parameterLabels = extractParameterLabels(specification.parameters, promptMetadata?.key);
  if (parameterLabels.length > 0)
  {
    parts.push(t("extensionPage.generationModels.parametersLabel", { parameters: parameterLabels.join(", ") }));
  }

  if (specification.supportsCancel === true)
  {
    parts.push(t("extensionPage.generationModels.cancellable"));
  }

  return parts;
}

export function collectAvailableGenerationModalities(
  models: readonly ExtensionAiModel[]
): AiModelModality[]
{
  const seen = new Set<AiModelModality>();
  for (const model of models)
  {
    for (const modality of GenerationService.getModelGenerationModalities(model))
    {
      seen.add(modality);
    }
  }
  return Array.from(seen);
}
