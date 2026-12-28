import React, { ReactElement, useMemo } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconEye } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  createUiContainer,
  flowing,
  string,
  StringRepresentation,
  stringUrl,
  table,
  tableColumn,
  TableColumnAlign,
  TableColumnWidthMode,
  tableRow,
  TableRow,
  timestamp
} from "@picteus/shared-core";
import { Image } from "@picteus/ws-client";

import { ViewMode } from "types";
import { useRepository } from "app/hooks";
import { useActionModalContext } from "app/context";
import { Common, freeForm, ImageItemWrapper, RepositoryIdentity, UiContainerView } from "app/components";
import { copyableSingleLineUrlModifiers, tableLabelOptions } from "../../ImageDataComputer.ts";
import ImageDataCard from "../ImageDataCard/ImageDataCard.tsx";
import { RepositoryDrawerContent, RepositoryMenu } from "../../../../../../screens/RepositoriesScreen/components";


type ImageInformationCardPropsType =
  {
    readonly image: Image;
    readonly viewMode: ViewMode;
    readonly isOpened: boolean;
    readonly onToggle: () => void;
    readonly onHide: () => void;
  };

export default function ImageInformationCard({
  image,
  viewMode,
  isOpened,
  onToggle,
  onHide
}: ImageInformationCardPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { addModal, removeModal } = useActionModalContext();
  const { data: repository } = useRepository(image.repositoryId);

  const uiContainer = useMemo(() =>
    {
      const rows: TableRow[] = [];

      rows.push(tableRow([
          string(t("field.id"), tableLabelOptions),
          string(image.id, { representation: StringRepresentation.token, modifiers: { monospace: true, copyable: true } })
        ])
      );

      if (image.parentId)
      {
        rows.push(tableRow([
            string(t("field.parent"), tableLabelOptions),
            freeForm((
              <ImageItemWrapper idOrImage={image.parentId} viewMode={viewMode} edge={Common.ImageThumbnailSmallEdge}/>
            ))
          ])
        );
      }

      if (repository)
      {
        rows.push(
          tableRow([
            string(t("field.repository"), tableLabelOptions),
            flowing([
              string(repository.name),
              freeForm(<Tooltip
                label={t("button.open")}
                position="right"
              >
                <ActionIcon
                  variant="default"
                  onClick={() =>
                  {
                    let modalId = "";
                    modalId = addModal({
                      title: (
                        <RepositoryIdentity
                          repository={repository}
                          footer={<RepositoryMenu repository={repository} onDeleted={() => removeModal(modalId)}/>}
                        />
                      ),
                      size: "m",
                      body: <RepositoryDrawerContent repository={repository}/>
                    });
                  }}
                >
                  <IconEye/>
                </ActionIcon>
              </Tooltip>)
            ])
          ])
        );
      }
      else if (image.repositoryId)
      {
        rows.push(
          tableRow([
            string(t("field.repository"), tableLabelOptions),
            string(image.repositoryId, { representation: StringRepresentation.token, modifiers: { monospace: true, copyable: true } })
          ])
        );
      }

      rows.push(tableRow([
          string(t("field.createdOn"), tableLabelOptions),
          timestamp(image.fileDates.creationDate)
        ])
      );
      rows.push(tableRow([
          string(t("field.modifiedOn"), tableLabelOptions),
          timestamp(image.fileDates.modificationDate)
        ])
      );
      rows.push(tableRow([
          string(t("field.importedOn"), tableLabelOptions),
          timestamp(image.creationDate)
        ])
      );

      if (image.sourceUrl)
      {
        rows.push(
          tableRow([
            string(t("field.sourceUrl"), tableLabelOptions),
            stringUrl(image.sourceUrl, { modifiers: copyableSingleLineUrlModifiers })
          ])
        );
      }

      return createUiContainer({
        elements: [
          table(rows, {
            columns: [
              tableColumn({ align: TableColumnAlign.left, width: 25, widthMode: TableColumnWidthMode.maximum }),
              tableColumn({ align: TableColumnAlign.left })
            ]
          })
        ]
      });
    },
    [ image, repository, viewMode, t, addModal, removeModal ]
  );

  return (
    <ImageDataCard
      title={t("imageDetail.information")}
      isOpened={isOpened}
      onToggle={onToggle}
      onHide={onHide}
    >
      <UiContainerView uiContainer={uiContainer}/>
    </ImageDataCard>
  );
}
