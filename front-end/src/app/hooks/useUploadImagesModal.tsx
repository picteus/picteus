import { useCallback } from "react";
import { IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Repository } from "@picteus/ws-client";

import { useActionModalContext } from "app/context";
import { Common, RepositoryModalTitle, UploadImagesModal } from "app/components";


type OpenUploadImagesModalFunctionType = (repository?: Repository) => void;

export default function useUploadImagesModal(): OpenUploadImagesModalFunctionType
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();

  return useCallback(
    (repository?: Repository): void =>
    {
      if (repository !== undefined)
      {
        addModal({
          title: (
            <RepositoryModalTitle
              repository={repository}
              title={t("imageUpload.modalTitle")}
            />
          ),
          size: "m",
          body: <UploadImagesModal repository={repository}/>
        });
        return;
      }

      addModal({
        title: t("imageUpload.modalTitle"),
        icon: { icon: <IconUpload stroke={Common.IconStrokeSize}/> },
        size: "m",
        body: <UploadImagesModal/>
      });
    },
    [ addModal, t ]
  );
}
