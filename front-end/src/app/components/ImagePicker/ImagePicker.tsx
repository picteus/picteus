import { ReactElement, useCallback, useMemo, useState } from "react";
import { Box, Button, Flex, Group, Stack, Tabs, Text } from "@mantine/core";
import { IconClock, IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { useImageSummariesByIds } from "app/hooks";
import ActionLink from "../ActionLink/ActionLink.tsx";
import { EntityIcons } from "../AppIcons/AppIcons.ts";
import Common from "../Common/Common.ts";
import FlexScrollArea from "../FlexScrollArea/FlexScrollArea.tsx";
import ImageThumbnailStrip from "../ImageThumbnailStrip/ImageThumbnailStrip.tsx";
import ModalActions from "../ModalActions/ModalActions.tsx";
import {
  CollectionsPickerTab,
  ImagePickerConstraintBadges,
  PickerOverlayPanel,
  RecentImagesPickerTab,
  RepositoriesPickerTab,
  UploadImagesPickerTab
} from "./components";
import { type ImagePickerConstraintsType, isSingleImageSelection } from "./ImagePickerUtils.ts";


type ImagePickerPropsType = {
  readonly initialSelectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onCancel: () => void;
  readonly onConfirm: (imageIds: string[]) => void;
};

type ImagePickerTabType = "recent" | "collections" | "repositories" | "upload";

const MAX_FOOTER_STACK_THUMBS = 3;

export default function ImagePicker({
  initialSelectedIds,
  constraints,
  onCancel,
  onConfirm
}: ImagePickerPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ activeTab, setActiveTab ] = useState<ImagePickerTabType>("recent");
  const [ hasVisitedCollections, setHasVisitedCollections ] = useState<boolean>(false);
  const [ hasVisitedRepositories, setHasVisitedRepositories ] = useState<boolean>(false);
  const [ hasVisitedUpload, setHasVisitedUpload ] = useState<boolean>(false);
  const [ draftIds, setDraftIds ] = useState<string[]>(() => [ ...initialSelectedIds ]);

  const canShowUploadTab = (constraints?.withTags?.length ?? 0) === 0;
  const effectiveActiveTab: ImagePickerTabType = canShowUploadTab === false && activeTab === "upload" ? "recent" : activeTab;

  const countRange = constraints?.countRange;
  const maximumCount = countRange?.maximum;
  const isSingle = isSingleImageSelection(countRange);
  const effectiveMinimumCount = countRange?.minimum !== undefined ? countRange.minimum : 1;
  const isSelectionValid =
    draftIds.length >= effectiveMinimumCount &&
    (maximumCount === undefined || draftIds.length <= maximumCount);

  const footerPreviewIds = useMemo<string[]>(
    () => draftIds.slice(0, MAX_FOOTER_STACK_THUMBS),
    [ draftIds ]
  );

  const { summaries: footerPreviewSummaries } = useImageSummariesByIds(footerPreviewIds, {
    scope: "footerSelected",
    keepPreviousData: true
  });

  const handleToggle = useCallback((imageId: string): void =>
  {
    setDraftIds(previousIds =>
    {
      if (isSingle === true)
      {
        return previousIds.length === 1 && previousIds[0] === imageId ? [] : [ imageId ];
      }
      if (previousIds.includes(imageId) === true)
      {
        return previousIds.filter(id => id !== imageId);
      }
      if (maximumCount !== undefined && previousIds.length >= maximumCount)
      {
        return previousIds;
      }
      return [ ...previousIds, imageId ];
    });
  }, [ isSingle, maximumCount ]);

  const handleSelectMany = useCallback((imageIds: readonly string[]): void =>
  {
    if (isSingle === true)
    {
      return;
    }
    setDraftIds(previousIds =>
    {
      const nextSet = new Set(previousIds);
      for (const imageId of imageIds)
      {
        if (maximumCount !== undefined && nextSet.size >= maximumCount)
        {
          break;
        }
        nextSet.add(imageId);
      }
      return Array.from(nextSet);
    });
  }, [ isSingle, maximumCount ]);

  const handleClear = useCallback((): void =>
  {
    setDraftIds([]);
  }, []);

  const handleConfirm = useCallback((): void =>
  {
    if (isSelectionValid === false)
    {
      return;
    }
    onConfirm(draftIds);
  }, [ isSelectionValid, draftIds, onConfirm ]);

  const CollectionsIcon = EntityIcons.collections;
  const RepositoriesIcon = EntityIcons.repositories;
  const selectedCountLabel = maximumCount !== undefined
    ? t("imagePicker.selectedCountWithMax", { count: draftIds.length, max: maximumCount })
    : t("imagePicker.selectedCount", { count: draftIds.length });

  return (
    <Flex direction="column" flex={1} mih={0} h="100%">
      <Stack gap="xs" flex="0 0 auto">
        <Group justify="space-between" align="center" gap="sm" wrap="wrap">
          <Tabs
            flex={1}
            value={effectiveActiveTab}
            onChange={nextValue =>
            {
              if (nextValue === "recent" || nextValue === "collections" || nextValue === "repositories" || nextValue === "upload")
              {
                setActiveTab(nextValue);
                if (nextValue === "collections")
                {
                  setHasVisitedCollections(true);
                }
                else if (nextValue === "repositories")
                {
                  setHasVisitedRepositories(true);
                }
                else if (nextValue === "upload")
                {
                  setHasVisitedUpload(true);
                }
              }
            }}
          >
            <Tabs.List>
              <Tabs.Tab
                value="recent"
                leftSection={<IconClock size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
              >
                {t("imagePicker.tabRecent")}
              </Tabs.Tab>
              <Tabs.Tab
                value="collections"
                leftSection={<CollectionsIcon size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
              >
                {t("field.collections")}
              </Tabs.Tab>
              <Tabs.Tab
                value="repositories"
                leftSection={<RepositoriesIcon size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
              >
                {t("field.repositories")}
              </Tabs.Tab>
              {canShowUploadTab === true && (
                <Tabs.Tab
                  value="upload"
                  leftSection={<IconUpload size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
                >
                  {t("imagePicker.tabUpload")}
                </Tabs.Tab>
              )}
            </Tabs.List>
          </Tabs>
          <ImagePickerConstraintBadges
            constraints={constraints}
            size="sm"
            withFormatsPrefix={true}
          />
        </Group>
      </Stack>

      <Box pos="relative" flex={1} mih={0} mr="calc(var(--mantine-spacing-md) * -1)">
        <PickerOverlayPanel isHidden={effectiveActiveTab !== "recent"}>
          <FlexScrollArea isContentFlex>
            <Flex direction="column" flex="1 0 auto" w="100%" pt="md" pr="md">
              <RecentImagesPickerTab
                selectedIds={draftIds}
                constraints={constraints}
                onToggle={handleToggle}
              />
            </Flex>
          </FlexScrollArea>
        </PickerOverlayPanel>
        {hasVisitedCollections === true && (
          <PickerOverlayPanel isHidden={effectiveActiveTab !== "collections"}>
            <CollectionsPickerTab
              isActive={effectiveActiveTab === "collections"}
              selectedIds={draftIds}
              constraints={constraints}
              onToggle={handleToggle}
              onSelectMany={handleSelectMany}
            />
          </PickerOverlayPanel>
        )}
        {hasVisitedRepositories === true && (
          <PickerOverlayPanel isHidden={effectiveActiveTab !== "repositories"}>
            <RepositoriesPickerTab
              isActive={effectiveActiveTab === "repositories"}
              selectedIds={draftIds}
              constraints={constraints}
              onToggle={handleToggle}
              onSelectMany={handleSelectMany}
            />
          </PickerOverlayPanel>
        )}
        {canShowUploadTab === true && hasVisitedUpload === true && (
          <PickerOverlayPanel isHidden={effectiveActiveTab !== "upload"}>
            <FlexScrollArea isContentFlex>
              <Flex direction="column" flex="1 0 auto" w="100%" pt="md" pr="md">
                <UploadImagesPickerTab
                  selectedIds={draftIds}
                  constraints={constraints}
                  onToggle={handleToggle}
                  onSelectMany={handleSelectMany}
                />
              </Flex>
            </FlexScrollArea>
          </PickerOverlayPanel>
        )}
      </Box>

      <ModalActions
        withCancelButton={false}
        leftSection={(
          <Group gap={10} align="center">
            {footerPreviewSummaries.length > 0 && (
              <ImageThumbnailStrip
                images={footerPreviewSummaries}
                edge={28}
                gap={-8}
                fit="cover"
                radius="sm"
              />
            )}
            <Text size="sm" fw={500} c={draftIds.length > 0 ? undefined : "dimmed"}>
              {selectedCountLabel}
            </Text>
            {draftIds.length > 0 && (
              <ActionLink onClick={handleClear}>
                {t("imagePicker.clear")}
              </ActionLink>
            )}
          </Group>
        )}
      >
        <Button variant="subtle" onClick={onCancel}>
          {t("button.cancel")}
        </Button>
        <Button disabled={isSelectionValid === false} onClick={handleConfirm}>
          {t("button.confirm")}
        </Button>
      </ModalActions>
    </Flex>
  );
}
