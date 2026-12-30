import { ReactElement, useCallback, useMemo } from "react";
import { Box, Divider, Flex, Stack } from "@mantine/core";
import { IconArrowRight, IconTopologyRing3 } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ExtensionImageEmbeddings, Image } from "@picteus/ws-client";

import { ViewMode } from "types";
import { useActionModalContext } from "app/context";
import { useAiModels, useClosestImages } from "app/hooks";
import { ActionLink, AIModelIdentity, ClosestEmbeddingsImages, Common, UiContainerView } from "app/components";

import { useImagePanelCustomizationContext } from "../../../../context/ImagePanelCustomizationContext.tsx";
import ImageDataCard from "../ImageDataCard/ImageDataCard.tsx";
import { builtInSectionIds, computeEmbeddingModelUiContainer } from "../../ImageDataComputer.ts";


type EmbeddingModelSectionPropsType =
  {
    readonly image: Image;
    readonly extensionId: string;
    readonly modelName: string;
    readonly viewMode: ViewMode;
    readonly isOpened: boolean;
  };

function EmbeddingModelSection({
  image,
  extensionId,
  modelName,
  viewMode,
  isOpened
}: EmbeddingModelSectionPropsType): ReactElement
{
  const { data: closestImages = [] } = useClosestImages(image.id, extensionId, modelName, 10, isOpened);

  const images = useMemo(() => closestImages.map(imageDistance => imageDistance.image),
    [ closestImages ]
  );

  const uiContainer = useMemo(() => computeEmbeddingModelUiContainer(images, viewMode),
    [ images, viewMode ]
  );

  return <UiContainerView uiContainer={uiContainer}/>;
}

type ImageEmbeddingsCardPropsType =
  {
    readonly image: Image;
    readonly embeddings: readonly ExtensionImageEmbeddings[];
    readonly viewMode: ViewMode;
    readonly isOpened: boolean;
    readonly onToggle: () => void;
    readonly onHide: () => void;
  };

export default function ImageEmbeddingsCard({
  image,
  embeddings,
  viewMode,
  isOpened,
  onToggle,
  onHide
}: ImageEmbeddingsCardPropsType): ReactElement | null
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();
  const { data: aiModels = [] } = useAiModels();
  const { sortAndFilterSectionExtensions } = useImagePanelCustomizationContext();

  const visibleEmbeddings = useMemo<ExtensionImageEmbeddings[]>(() =>
  {
    const entries = embeddings.map(extensionEmbeddings => [ extensionEmbeddings.id, extensionEmbeddings ] as const);
    return sortAndFilterSectionExtensions(builtInSectionIds.embeddings, entries)
      .map(([ , extensionEmbeddings ]) => extensionEmbeddings);
  }, [ embeddings, sortAndFilterSectionExtensions ]);

  const handleExploreSimilar = useCallback((extensionId: string, modelId: string): void =>
  {
    addModal({
      isStackable: true,
      icon: { icon: <IconTopologyRing3 stroke={Common.IconStrokeSize}/> },
      title: t("closestEmbeddingsImagesModal.title"),
      size: "l",
      body: (
        <ClosestEmbeddingsImages
          image={image}
          viewMode={viewMode}
          initialEmbeddingName={{ extensionId, name: modelId }}
        />
      )
    });
  }, [ addModal, image, t, viewMode ]);

  const totalEmbeddingsCount = useMemo(() => visibleEmbeddings.reduce((accumulated, extensionEmbeddings) => accumulated + extensionEmbeddings.embeddings.length, 0),
    [ visibleEmbeddings ]
  );

  if (totalEmbeddingsCount === 0)
  {
    return null;
  }

  return (
    <ImageDataCard
      icon={<IconTopologyRing3 size={Common.IconXSmallSize}/>}
      title={t("imageDetail.embeddings")}
      subtitle={t("imageDetail.embeddingsSubtitle")}
      count={totalEmbeddingsCount}
      isOpened={isOpened}
      onToggle={onToggle}
      onHide={onHide}
    >
      <Stack gap="md">
        {visibleEmbeddings.map((extensionEmbeddings, extensionIndex) =>
        {
          return (
            <Box key={extensionEmbeddings.id}>
              {extensionIndex > 0 && <Divider mb="sm"/>}
              <Stack gap="sm">
                {extensionEmbeddings.embeddings.map((embedding) =>
                {
                  const matchedModel = aiModels.find(
                    model => model.extensionId === extensionEmbeddings.id && model.technicalId === embedding.id
                  );
                  return (
                    <Box key={`${extensionEmbeddings.id}-${embedding.id}`}>
                      <Flex align="center" justify="space-between" gap="xs" mb="xs">
                        <AIModelIdentity
                          model={matchedModel ?? {
                            name: embedding.id,
                            technicalId: embedding.id,
                            extensionId: extensionEmbeddings.id
                          }}
                          size="sm"
                          withExtensionIcon={visibleEmbeddings.length > 1}
                          withTechnicalId={false}
                        />
                        <ActionLink
                          size="sm"
                          c="blue"
                          flex="0 0 auto"
                          rightSection={<IconArrowRight size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
                          onClick={() =>
                          {
                            handleExploreSimilar(extensionEmbeddings.id, embedding.id);
                          }}
                        >
                          {t("imageDetail.exploreSimilar")}
                        </ActionLink>
                      </Flex>
                      <EmbeddingModelSection
                        image={image}
                        extensionId={extensionEmbeddings.id}
                        modelName={embedding.id}
                        viewMode={viewMode}
                        isOpened={isOpened}
                      />
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          );
        })}
      </Stack>
    </ImageDataCard>
  );
}
