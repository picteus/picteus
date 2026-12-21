import React, { ReactElement, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { ExtensionImageFeature } from "@picteus/ws-client";

import { ViewMode } from "types";
import { builtInSectionIds, computeRecipeFeatureContainers } from "../../ImageDataComputer.ts";
import ImageFeatureCard from "../ImageFeatureCard/ImageFeatureCard.tsx";


type ImageRecipeCardPropsType =
  {
    readonly recipeFeatures: readonly ExtensionImageFeature[];
    readonly viewMode: ViewMode;
    readonly isOpened: boolean;
    readonly onToggle: () => void;
    readonly onHide: () => void;
  };

export default function ImageRecipeCard({
  recipeFeatures,
  viewMode,
  isOpened,
  onToggle,
  onHide
}: ImageRecipeCardPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const featureContainers = useMemo(() => computeRecipeFeatureContainers(recipeFeatures, t, viewMode),
    [ recipeFeatures, t, viewMode ]
  );

  if (featureContainers.length === 0)
  {
    return null;
  }

  return (
    <ImageFeatureCard
      sectionId={builtInSectionIds.recipe}
      title={t("imageDetail.recipe")}
      featureContainers={featureContainers}
      isOpened={isOpened}
      onToggle={onToggle}
      onHide={onHide}
    />
  );
}
