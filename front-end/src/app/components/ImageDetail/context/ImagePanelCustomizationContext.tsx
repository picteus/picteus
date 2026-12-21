import React, { ReactElement, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { CommandEntity, Extension, Image, ImageFeatureType, ManifestCapabilityId } from "@picteus/ws-client";

import { ImageCommandType, UiExtensionCommandType } from "types";
import { capitalizeText } from "utils";
import createHmrStableContext from "app/context/createHmrStableContext.ts";
import { useExtensionCommands, useExtensions, useExtensionsWithCapability, useImageAllEmbeddings } from "app/hooks";
import { ExtensionsService, StorageService } from "app/services";

import {
  builtInSectionIds,
  computeAvailableSectionDescriptors,
  defaultOrderSectionIds,
  ImageDataSectionDescriptorType,
  isDisplayedInFeatureTypeCards,
  isDisplayedInRecipeCard
} from "../components/ImageData/ImageDataComputer.ts";
import { cloneSectionExtensionMap } from "../components/ImagePanelCustomizeDrawer/reorderItems.ts";


export const MAX_VISIBLE_PANEL_COMMANDS = 6;

const IMAGE_COMMAND_ENTITIES = [ CommandEntity.Images, CommandEntity.Image ];
const FEATURE_SECTION_PREFIX = "feature:";

export type ImagePanelCustomizationTabType = "commands" | "cards";

export type ImagePanelCustomizableCommandType =
  {
    readonly id: string;
    readonly commandId: string;
    readonly extensionId: string;
    readonly extensionName: string;
    readonly label: string;
    readonly isAvailableOnImage: boolean;
    readonly command: UiExtensionCommandType["command"];
  };

export type ImagePanelSectionExtensionItemType =
  {
    readonly extensionId: string;
    readonly extensionName: string;
    readonly isPresentOnImage: boolean;
  };

export type ImagePanelCardItemType =
  {
    readonly id: string;
    readonly label: string;
    readonly isVisible: boolean;
    readonly badge?: string | number;
    readonly hasExtensions: boolean;
    readonly extensions: readonly ImagePanelSectionExtensionItemType[];
  };

export type ImagePanelCustomizationDraftType =
  {
    readonly commandsOrder: readonly string[];
    readonly sectionsOrder: readonly string[];
    readonly hiddenSectionIds: readonly string[];
    readonly sectionExtensionsOrder: Readonly<Record<string, readonly string[]>>;
    readonly sectionHiddenExtensions: Readonly<Record<string, readonly string[]>>;
  };

export type ImagePanelCustomizationContextType =
  {
    readonly sections: readonly ImagePanelCardItemType[];
    readonly sectionsOrder: readonly string[];
    readonly hiddenSectionIds: readonly string[];
    readonly sectionExtensionsOrder: Readonly<Record<string, readonly string[]>>;
    readonly sectionHiddenExtensions: Readonly<Record<string, readonly string[]>>;
    readonly commandsOrder: readonly string[];
    readonly defaultExtensionCommands: readonly ImagePanelCustomizableCommandType[];
    readonly sortImageCommands: (commands: readonly ImageCommandType[]) => ImageCommandType[];
    readonly sortAndFilterSectionExtensions: <T>(
      sectionId: string,
      entries: readonly (readonly [ string, T ])[]
    ) => (readonly [ string, T ])[];
    readonly hideSection: (sectionId: string) => void;
    readonly applyCustomization: (draft: ImagePanelCustomizationDraftType) => void;
    readonly isDrawerOpened: boolean;
    readonly activeTab: ImagePanelCustomizationTabType;
    readonly openDrawer: (tab?: ImagePanelCustomizationTabType) => void;
    readonly closeDrawer: () => void;
  };

type ImagePanelCustomizationProviderPropsType =
  {
    readonly image: Image;
    readonly children: ReactNode;
  };

const ImagePanelCustomizationContext = createHmrStableContext<ImagePanelCustomizationContextType | null>(
  import.meta.hot,
  "imagePanelCustomizationContext",
  null
);

export function useImagePanelCustomizationContext(): ImagePanelCustomizationContextType
{
  const context = useContext(ImagePanelCustomizationContext);
  if (context === null)
  {
    throw new Error(
      "useImagePanelCustomizationContext must be used within an ImagePanelCustomizationProvider"
    );
  }
  return context;
}

function isSectionWithExtensions(sectionId: string): boolean
{
  return sectionId !== builtInSectionIds.information && sectionId !== builtInSectionIds.metadata;
}

export function sortByOrder<T>(
  items: readonly T[],
  getId: (item: T) => string,
  orderIds: readonly string[]
): T[]
{
  if (orderIds.length === 0)
  {
    return [ ...items ];
  }

  const orderMap = new Map<string, number>();
  orderIds.forEach((id, index) => orderMap.set(id, index));

  return items
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((firstEntry, secondEntry) =>
    {
      const firstRank = orderMap.get(getId(firstEntry.item)) ?? Number.MAX_SAFE_INTEGER;
      const secondRank = orderMap.get(getId(secondEntry.item)) ?? Number.MAX_SAFE_INTEGER;
      if (firstRank !== secondRank)
      {
        return firstRank - secondRank;
      }
      return firstEntry.originalIndex - secondEntry.originalIndex;
    })
    .map(entry => entry.item);
}

function computePresentExtensionIdsForSection(
  sectionId: string,
  image: Image,
  embeddingExtensionIds: readonly string[]
): string[]
{
  const extensionIds: string[] = [];
  const seen = new Set<string>();

  function collect(extensionId: string): void
  {
    if (seen.has(extensionId) === false)
    {
      seen.add(extensionId);
      extensionIds.push(extensionId);
    }
  }

  if (sectionId === builtInSectionIds.tags)
  {
    for (const tag of image.tags ?? [])
    {
      collect(tag.id);
    }
    return extensionIds;
  }

  if (sectionId === builtInSectionIds.embeddings)
  {
    for (const extensionId of embeddingExtensionIds)
    {
      collect(extensionId);
    }
    return extensionIds;
  }

  if (sectionId === builtInSectionIds.recipe)
  {
    for (const feature of image.features)
    {
      if (isDisplayedInRecipeCard(feature) === true)
      {
        collect(feature.id);
      }
    }
    return extensionIds;
  }

  if (sectionId === builtInSectionIds.rawFeatures)
  {
    for (const feature of image.features)
    {
      if (isDisplayedInRecipeCard(feature) === false && isDisplayedInFeatureTypeCards(feature) === false)
      {
        collect(feature.id);
      }
    }
    return extensionIds;
  }

  if (sectionId.startsWith(FEATURE_SECTION_PREFIX) === true)
  {
    const featureType = sectionId.slice(FEATURE_SECTION_PREFIX.length) as ImageFeatureType;
    for (const feature of image.features)
    {
      if (feature.type === featureType && isDisplayedInFeatureTypeCards(feature) === true)
      {
        collect(feature.id);
      }
    }
  }

  return extensionIds;
}

function computeCapableExtensionsForSection(
  sectionId: string,
  tagExtensions: readonly Extension[],
  embeddingExtensions: readonly Extension[],
  featureExtensions: readonly Extension[],
  generationExtensions: readonly Extension[]
): Extension[]
{
  if (sectionId === builtInSectionIds.tags)
  {
    return [ ...tagExtensions ];
  }

  if (sectionId === builtInSectionIds.embeddings)
  {
    return [ ...embeddingExtensions ];
  }

  if (sectionId === builtInSectionIds.recipe)
  {
    const combinedById = new Map<string, Extension>();
    for (const extension of [ ...featureExtensions, ...generationExtensions ])
    {
      combinedById.set(extension.manifest.id, extension);
    }
    return Array.from(combinedById.values());
  }

  if (sectionId === `${FEATURE_SECTION_PREFIX}${ImageFeatureType.Caption}`)
  {
    return featureExtensions.filter(extension =>
      ExtensionsService.computeInstructionCapabilities(extension).hasCaptionCapability === true
    );
  }

  if (sectionId.startsWith(FEATURE_SECTION_PREFIX) === true || sectionId === builtInSectionIds.rawFeatures)
  {
    return [ ...featureExtensions ];
  }

  return [];
}

export function ImagePanelCustomizationProvider({
  image,
  children
}: ImagePanelCustomizationProviderPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: embeddings = [] } = useImageAllEmbeddings(image.id);
  const { data: extensions = [] } = useExtensions();
  const rawExtensionCommands = useExtensionCommands(IMAGE_COMMAND_ENTITIES);
  const tagExtensions = useExtensionsWithCapability(ManifestCapabilityId.ImageTags);
  const embeddingExtensions = useExtensionsWithCapability(ManifestCapabilityId.ImageEmbeddings);
  const featureExtensions = useExtensionsWithCapability(ManifestCapabilityId.ImageFeatures);
  const generationExtensions = useExtensionsWithCapability(ManifestCapabilityId.ImageGeneration);

  const [ hiddenSectionIds, setHiddenSectionIds ] = useState<string[]>(
    () => StorageService.getImageDetailHiddenSections([])
  );
  const [ sectionsOrder, setSectionsOrder ] = useState<string[]>(
    () => StorageService.getImageDetailSectionsOrder([ ...defaultOrderSectionIds ])
  );
  const [ commandsOrder, setCommandsOrder ] = useState<string[]>(
    () => StorageService.getImageDetailCommandsOrder()
  );
  const [ sectionExtensionsOrder, setSectionExtensionsOrder ] = useState<Record<string, string[]>>(
    () => StorageService.getImageDetailSectionExtensionsOrder()
  );
  const [ sectionHiddenExtensions, setSectionHiddenExtensions ] = useState<Record<string, string[]>>(
    () => StorageService.getImageDetailSectionHiddenExtensions()
  );

  const [ isDrawerOpened, setIsDrawerOpened ] = useState<boolean>(false);
  const [ activeTab, setActiveTab ] = useState<ImagePanelCustomizationTabType>("commands");

  useEffect(() =>
  {
    StorageService.setImageDetailHiddenSections(hiddenSectionIds);
  }, [ hiddenSectionIds ]);

  useEffect(() =>
  {
    StorageService.setImageDetailSectionsOrder(sectionsOrder);
  }, [ sectionsOrder ]);

  useEffect(() =>
  {
    StorageService.setImageDetailCommandsOrder(commandsOrder);
  }, [ commandsOrder ]);

  useEffect(() =>
  {
    StorageService.setImageDetailSectionExtensionsOrder(sectionExtensionsOrder);
  }, [ sectionExtensionsOrder ]);

  useEffect(() =>
  {
    StorageService.setImageDetailSectionHiddenExtensions(sectionHiddenExtensions);
  }, [ sectionHiddenExtensions ]);

  const extensionNameById = useMemo<Map<string, string>>(() =>
  {
    const map = new Map<string, string>();
    for (const extension of extensions)
    {
      map.set(extension.manifest.id, extension.manifest.name);
    }
    return map;
  }, [ extensions ]);

  const embeddingExtensionIds = useMemo<string[]>(
    () => embeddings.map(extensionEmbedding => extensionEmbedding.id),
    [ embeddings ]
  );

  const availableSections = useMemo<ImageDataSectionDescriptorType[]>(
    () => computeAvailableSectionDescriptors(image, t, embeddings),
    [ image, t, embeddings ]
  );

  const effectiveSectionsOrder = useMemo<string[]>(() =>
  {
    const missingIds = availableSections
      .map(section => section.id)
      .filter(id => sectionsOrder.includes(id) === false);
    if (missingIds.length === 0)
    {
      return sectionsOrder;
    }
    return [ ...sectionsOrder, ...missingIds ];
  }, [ availableSections, sectionsOrder ]);

  const sortedAvailableSections = useMemo<ImageDataSectionDescriptorType[]>(
    () => sortByOrder(availableSections, section => section.id, effectiveSectionsOrder),
    [ availableSections, effectiveSectionsOrder ]
  );

  const sections = useMemo<ImagePanelCardItemType[]>(() =>
  {
    return sortedAvailableSections.map(section =>
    {
      const hasExtensions = isSectionWithExtensions(section.id);
      if (hasExtensions === false)
      {
        return {
          id: section.id,
          label: section.label,
          isVisible: hiddenSectionIds.includes(section.id) === false,
          badge: section.badge,
          hasExtensions: false,
          extensions: []
        };
      }

      const presentIds = computePresentExtensionIdsForSection(section.id, image, embeddingExtensionIds);
      const presentSet = new Set<string>(presentIds);
      const capableExtensions = computeCapableExtensionsForSection(
        section.id,
        tagExtensions,
        embeddingExtensions,
        featureExtensions,
        generationExtensions
      );

      const defaultItems: ImagePanelSectionExtensionItemType[] = presentIds.map(extensionId => ({
        extensionId,
        extensionName: extensionNameById.get(extensionId) ?? capitalizeText(extensionId),
        isPresentOnImage: true
      }));

      const missingCapableItems: ImagePanelSectionExtensionItemType[] = capableExtensions
        .filter(extension => presentSet.has(extension.manifest.id) === false)
        .sort((firstExtension, secondExtension) =>
          firstExtension.manifest.name.localeCompare(secondExtension.manifest.name)
        )
        .map(extension => ({
          extensionId: extension.manifest.id,
          extensionName: extension.manifest.name,
          isPresentOnImage: false
        }));

      const defaultExtensions = [ ...defaultItems, ...missingCapableItems ];

      return {
        id: section.id,
        label: section.label,
        isVisible: hiddenSectionIds.includes(section.id) === false,
        badge: section.badge,
        hasExtensions: defaultExtensions.length > 0,
        extensions: defaultExtensions
      };
    });
  }, [
    sortedAvailableSections,
    hiddenSectionIds,
    image,
    embeddingExtensionIds,
    tagExtensions,
    embeddingExtensions,
    featureExtensions,
    generationExtensions,
    extensionNameById
  ]);

  const defaultExtensionCommands = useMemo<ImagePanelCustomizableCommandType[]>(() =>
  {
    const imageTagValues = new Set<string>((image.tags ?? []).map(tag => tag.value));

    return rawExtensionCommands.map(extensionCommand =>
    {
      const manifest = extensionCommand.extension.manifest;
      const commandIdentifier = extensionCommand.command.id ?? "";
      const compositeId = `${manifest.id}-${commandIdentifier}`;
      const requiredTags = extensionCommand.command.withTags;
      const isAvailableOnImage = requiredTags !== undefined && requiredTags.length > 0
        ? requiredTags.some(tag => imageTagValues.has(tag))
        : true;

      return {
        id: compositeId,
        commandId: commandIdentifier,
        extensionId: manifest.id,
        extensionName: manifest.name,
        label: extensionCommand.command.label ?? "",
        isAvailableOnImage,
        command: extensionCommand.command
      };
    });
  }, [ rawExtensionCommands, image.tags ]);

  const sortImageCommands = useCallback((commands: readonly ImageCommandType[]): ImageCommandType[] =>
  {
    return sortByOrder(commands, command => command.id, commandsOrder);
  }, [ commandsOrder ]);

  const sortAndFilterSectionExtensions = useCallback(<T,>(
    sectionId: string,
    entries: readonly (readonly [ string, T ])[]
  ): (readonly [ string, T ])[] =>
  {
    const hiddenSet = new Set<string>(sectionHiddenExtensions[sectionId] ?? []);
    const visibleEntries = entries.filter(([ extensionId ]) => hiddenSet.has(extensionId) === false);
    const savedOrder = sectionExtensionsOrder[sectionId] ?? [];
    return sortByOrder(visibleEntries, ([ extensionId ]) => extensionId, savedOrder);
  }, [ sectionHiddenExtensions, sectionExtensionsOrder ]);

  const hideSection = useCallback((sectionId: string): void =>
  {
    setHiddenSectionIds(previous =>
      previous.includes(sectionId) ? previous : [ ...previous, sectionId ]
    );
  }, []);

  const applyCustomization = useCallback((draft: ImagePanelCustomizationDraftType): void =>
  {
    setCommandsOrder([ ...draft.commandsOrder ]);
    setSectionsOrder([ ...draft.sectionsOrder ]);
    setHiddenSectionIds([ ...draft.hiddenSectionIds ]);
    setSectionExtensionsOrder(cloneSectionExtensionMap(draft.sectionExtensionsOrder));
    setSectionHiddenExtensions(cloneSectionExtensionMap(draft.sectionHiddenExtensions, true));
  }, []);

  const openDrawer = useCallback((tab: ImagePanelCustomizationTabType = "commands"): void =>
  {
    setActiveTab(tab);
    setIsDrawerOpened(true);
  }, []);

  const closeDrawer = useCallback((): void =>
  {
    setIsDrawerOpened(false);
  }, []);

  const contextValue = useMemo<ImagePanelCustomizationContextType>(() => ({
    sections,
    sectionsOrder: effectiveSectionsOrder,
    hiddenSectionIds,
    sectionExtensionsOrder,
    sectionHiddenExtensions,
    commandsOrder,
    defaultExtensionCommands,
    sortImageCommands,
    sortAndFilterSectionExtensions,
    hideSection,
    applyCustomization,
    isDrawerOpened,
    activeTab,
    openDrawer,
    closeDrawer
  }), [
    sections,
    effectiveSectionsOrder,
    hiddenSectionIds,
    sectionExtensionsOrder,
    sectionHiddenExtensions,
    commandsOrder,
    defaultExtensionCommands,
    sortImageCommands,
    sortAndFilterSectionExtensions,
    hideSection,
    applyCustomization,
    isDrawerOpened,
    activeTab,
    openDrawer,
    closeDrawer
  ]);

  return (
    <ImagePanelCustomizationContext.Provider value={contextValue}>
      {children}
    </ImagePanelCustomizationContext.Provider>
  );
}
