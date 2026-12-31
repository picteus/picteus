import { useCallback } from "react";
import { IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { type TFunction } from "i18next";

import { ImageOrSummary } from "types";
import { useActionModalContext } from "app/context";
import { type GenerationInitialConfigurationType } from "app/services";
import { Common, type ImageGenerationInitialModelType, ImageGenerationModal } from "app/components";


type ImageGenerationModalTitleModeType = "new" | "rerun" | "remix";

export type OpenImageGenerationModalParametersType =
  {
    readonly seedImages?: readonly ImageOrSummary[];
    readonly initialJob?: GenerationInitialConfigurationType;
    readonly initialModel?: ImageGenerationInitialModelType;
    readonly titleMode?: ImageGenerationModalTitleModeType;
    readonly isStackable?: boolean;
  };

export type OpenImageGenerationModalFunctionType = (parameters?: OpenImageGenerationModalParametersType) => void;

function resolveModalTitle(
  t: TFunction,
  titleMode: ImageGenerationModalTitleModeType | undefined,
  seedImages: readonly ImageOrSummary[] | undefined,
  initialJob: GenerationInitialConfigurationType | undefined
): string
{
  if (titleMode === "remix")
  {
    return t("generation.modal.remixTitle");
  }
  if (titleMode === "rerun")
  {
    return t("generation.modal.rerunTitle");
  }
  if (titleMode === "new")
  {
    return t("generation.modal.newTitle");
  }
  if (seedImages !== undefined && seedImages.length > 0)
  {
    return t("generation.modal.title", { count: seedImages.length });
  }
  if (initialJob !== undefined)
  {
    return t("generation.modal.rerunTitle");
  }
  return t("generation.modal.newTitle");
}

export default function useImageGenerationModal(): OpenImageGenerationModalFunctionType
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();

  return useCallback(
    ({
      seedImages,
      initialJob,
      initialModel,
      titleMode,
      isStackable
    }: OpenImageGenerationModalParametersType = {}): void =>
    {
      const title = resolveModalTitle(t, titleMode, seedImages, initialJob);

      addModal({
        isStackable,
        isFullHeight: true,
        icon: { icon: <IconSparkles stroke={Common.IconStrokeSize}/> },
        title,
        size: "m",
        body: <ImageGenerationModal seedImages={seedImages} initialJob={initialJob} initialModel={initialModel}/>
      });
    },
    [ addModal, t ]
  );
}
