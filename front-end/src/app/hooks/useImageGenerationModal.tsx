import { useCallback } from "react";
import { IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { GenerationJob } from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { useActionModalContext } from "app/context";
import { Common, type ImageGenerationInitialModelType, ImageGenerationModal } from "app/components";


export type OpenImageGenerationModalParametersType =
  {
    readonly seedImages?: readonly ImageOrSummary[];
    readonly initialJob?: GenerationJob;
    readonly initialModel?: ImageGenerationInitialModelType;
    readonly isStackable?: boolean;
  };

export type OpenImageGenerationModalFunctionType = (parameters?: OpenImageGenerationModalParametersType) => void;

export default function useImageGenerationModal(): OpenImageGenerationModalFunctionType
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();

  return useCallback(
    ({
      seedImages,
      initialJob,
      initialModel,
      isStackable
    }: OpenImageGenerationModalParametersType = {}): void =>
    {
      const title = seedImages !== undefined && seedImages.length > 0
        ? t("generation.modal.title", { count: seedImages.length })
        : initialJob !== undefined
          ? t("generation.modal.rerunTitle")
          : t("generation.modal.newTitle");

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
