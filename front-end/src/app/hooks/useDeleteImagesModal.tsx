import { useCallback } from "react";
import { IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type ImageOrSummary } from "types";
import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import { ImageService } from "app/services";
import { Common, DeleteImagesConfirmModal } from "app/components";


type OpenDeleteImagesModalParametersType =
  {
    readonly images: readonly ImageOrSummary[];
    readonly onSuccess?: () => void;
    readonly isStackable?: boolean;
  };

type OpenDeleteImagesModalFunctionType = (parameters: OpenDeleteImagesModalParametersType) => void;

export default function useDeleteImagesModal(): OpenDeleteImagesModalFunctionType
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();

  return useCallback(
    ({
      images,
      onSuccess,
      isStackable
    }: OpenDeleteImagesModalParametersType): void =>
    {
      if (images.length === 0)
      {
        return;
      }

      addModal({
        isStackable,
        icon: { icon: <IconTrash stroke={Common.IconStrokeSize}/> },
        title: t("commands.deleteImagesModal.title", { count: images.length }),
        size: "m",
        body: (
          <DeleteImagesConfirmModal
            images={images}
            onConfirmDelete={async (shouldDeleteFile: boolean): Promise<void> =>
            {
              for (const image of images)
              {
                await ImageService.destroy(image.id, shouldDeleteFile);
              }
              ToastService.success();
              onSuccess?.();
            }}
          />
        )
      });
    },
    [ addModal, t ]
  );
}
