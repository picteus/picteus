import { ReactElement, useEffect, useMemo, useState } from "react";

import { AiModelModality, ExtensionIdImageEmbeddingName } from "@picteus/ws-client";

import { useAiModels, useEmbeddingsNames, useExtensions } from "app/hooks";
import { StorageService } from "app/services";
import AIModelIdentity from "../AIModelIdentity/AIModelIdentity.tsx";
import { MenuItemEntry } from "../ActionEntry/ActionEntry.tsx";
import StandardMenu from "../StandardMenu/StandardMenu.tsx";


type EmbeddingSelectPropsType =
  {
    readonly initialEmbeddingName?: ExtensionIdImageEmbeddingName;
    readonly extensionId?: string;
    readonly requireTextModality?: boolean;
    readonly onSelected: (selected?: ExtensionIdImageEmbeddingName) => void;
  };

export default function EmbeddingSelect(
  {
    initialEmbeddingName,
    extensionId,
    requireTextModality,
    onSelected
  }: EmbeddingSelectPropsType
): ReactElement
{
  const { data: embeddingsNames = [] } = useEmbeddingsNames();
  const { data: extensions = [] } = useExtensions();
  const { data: aiModels = [] } = useAiModels();
  const [ selectedEmbeddingKey, setSelectedEmbeddingKey ] = useState<string | undefined>();

  const separator = "/";

  function computeEmbeddingKey(item: ExtensionIdImageEmbeddingName): string
  {
    return `${item.extensionId}${separator}${item.name}`;
  }

  function getModelDisplayName(item: ExtensionIdImageEmbeddingName): string
  {
    const model = aiModels.find(
      (entry) => entry.extensionId === item.extensionId && entry.technicalId === item.name
    );
    return model?.name ?? item.name;
  }

  const filteredEmbeddingsNames = useMemo((): ExtensionIdImageEmbeddingName[] =>
  {
    return embeddingsNames.filter((item) =>
    {
      if (extensionId && item.extensionId !== extensionId)
      {
        return false;
      }
      if (requireTextModality)
      {
        const model = aiModels.find(
          (entry) => entry.extensionId === item.extensionId && entry.technicalId === item.name
        );
        if (!model?.modalities || model.modalities.includes(AiModelModality.TextEmbeddings) === false)
        {
          return false;
        }
      }
      return true;
    });
  }, [ embeddingsNames, extensionId, requireTextModality, aiModels ]);

  useEffect(() =>
  {
    let selected: string | undefined = initialEmbeddingName
      ? computeEmbeddingKey(initialEmbeddingName)
      : StorageService.getClosestImagesEmbeddingName();

    if (!selected || !filteredEmbeddingsNames.some((item) => computeEmbeddingKey(item) === selected))
    {
      if (filteredEmbeddingsNames.length > 0)
      {
        selected = computeEmbeddingKey(filteredEmbeddingsNames[0]);
      }
      else
      {
        selected = undefined;
      }
    }

    setSelectedEmbeddingKey(selected);
    const selectedItem = filteredEmbeddingsNames.find((item) => computeEmbeddingKey(item) === selected);
    onSelected(selectedItem);
  }, [ filteredEmbeddingsNames ]);

  function handleSelectEmbedding(item: ExtensionIdImageEmbeddingName): void
  {
    const key = computeEmbeddingKey(item);
    setSelectedEmbeddingKey(key);
    onSelected(item);
    StorageService.setClosestImagesEmbeddingName(key);
  }

  const selectedItem = filteredEmbeddingsNames.find((item) => computeEmbeddingKey(item) === selectedEmbeddingKey);
  const selectedModel = selectedItem !== undefined
    ? aiModels.find(entry => entry.extensionId === selectedItem.extensionId && entry.technicalId === selectedItem.name)
    : undefined;
  const selectedExtension = selectedItem !== undefined
    ? extensions.find(candidate => candidate.manifest.id === selectedItem.extensionId)
    : undefined;

  return (
    <StandardMenu
      targetChildren={
        selectedItem !== undefined ? (
          <AIModelIdentity
            model={selectedModel ?? {
              name: selectedItem.name,
              technicalId: selectedItem.name,
              extensionId: selectedItem.extensionId
            }}
            extension={selectedExtension}
            size="sm"
            withExtensionIcon={true}
            withTechnicalId={false}
          />
        ) : null
      }
      dropdownChildren={
        filteredEmbeddingsNames.map((embeddingName) =>
        {
          const extension = extensions.find((anExtension) => anExtension.manifest.id === embeddingName.extensionId);
          const label = getModelDisplayName(embeddingName);
          return (
            <MenuItemEntry
              key={computeEmbeddingKey(embeddingName)}
              extensionId={embeddingName.extensionId}
              label={label}
              subLabel={extension?.manifest.name || embeddingName.extensionId}
              onClick={() => handleSelectEmbedding(embeddingName)}
            />
          );
        })
      }
      width={200}
    />
  );
}
