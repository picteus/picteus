import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { type Collection } from "@picteus/ws-client";

import { useCollections } from "app/hooks";
import CollectionLabel from "../../../CollectionLabel/CollectionLabel.tsx";
import { type ImagePickerConstraintsType } from "../../ImagePickerUtils.ts";
import GroupedImagesPickerTab from "../GroupedImagesPickerTab/GroupedImagesPickerTab.tsx";


interface CollectionsPickerTabPropsType
{

  readonly isActive: boolean;
  readonly selectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onToggle: (imageId: string) => void;
  readonly onSelectMany: (imageIds: readonly string[]) => void;

}

export default function CollectionsPickerTab({
  isActive,
  selectedIds,
  constraints,
  onToggle,
  onSelectMany
}: CollectionsPickerTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: collections = [], isLoading: isCollectionsLoading } = useCollections();

  return (
    <GroupedImagesPickerTab<Collection>
      isActive={isActive}
      items={collections}
      isItemsLoading={isCollectionsLoading}
      getItemId={collection => collection.id}
      getItemSearchFilter={collection => collection.filter}
      renderCardLabel={collection => <CollectionLabel collection={collection}/>}
      renderActivePill={collection => <CollectionLabel collection={collection} variant="pill"/>}
      backButtonLabel={t("field.collections")}
      previewQueryScope="collectionPreview"
      imagesQueryScope="collectionImages"
      emptyStateScope="collection"
      noItemsTitle={t("imagePicker.noCollectionsTitle")}
      noItemsDescription={t("imagePicker.noCollectionsDescription")}
      emptyItemTitle={t("imagePicker.emptyCollectionTitle")}
      emptyItemDescription={t("imagePicker.emptyCollectionDescription")}
      selectedIds={selectedIds}
      constraints={constraints}
      onToggle={onToggle}
      onSelectMany={onSelectMany}
    />
  );
}
