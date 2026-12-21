import React, { ReactElement, RefObject, useCallback, useEffect } from "react";
import { Table, Text } from "@mantine/core";
import { useIntersection } from "@mantine/hooks";
import { useTranslation } from "react-i18next";

import { ImageItemMode, ImageOrSummary, ImageWithCaption } from "types";
import { useContainerDimensions, useImageDetailModal } from "app/hooks";
import FormatedDate from "../FormatedDate/FormatedDate.tsx";
import ImageItem from "../ImageItem/ImageItem.tsx";
import StandardTable from "../StandardTable/StandardTable.tsx";
import TableHeaderCell from "../TableHeaderCell/TableHeaderCell.tsx";
import { ImageDimensions, ImageWeight } from "../ImageDetail/components";


type ImageTablePropsType = {
  readonly images: ImageOrSummary[];
  readonly loadMore: () => void;
  readonly containerRef: RefObject<HTMLElement>;
  readonly imageItemMode?: ImageItemMode;
};

export default function ImageTable({
  images,
  loadMore,
  containerRef,
  imageItemMode
}: ImageTablePropsType): ReactElement | null
{
  const edge = 160;
  const { width: containerWidth } = useContainerDimensions(containerRef);
  const openImageDetailModal = useImageDetailModal();
  const handleOnClick = useCallback((image: ImageOrSummary): void =>
  {
    openImageDetailModal({
      image,
      images,
      viewMode: "table"
    });
  }, [ openImageDetailModal, images ]);
  const [ t ] = useTranslation();
  const { ref, entry } = useIntersection({ root: null, threshold: 0.1 });

  useEffect(() =>
  {
    if (entry?.isIntersecting === true)
    {
      loadMore();
    }
  }, [ entry?.isIntersecting, loadMore ]);

  if (!images || images.length === 0 || containerWidth <= 0)
  {
    return null;
  }

  const rows = images.map((image) => (
    <Table.Tr key={image.id}>
      <Table.Td style={{ width: edge }}>
        <ImageItem
          image={image}
          overlay={(image as ImageWithCaption).caption}
          width={edge}
          height={edge}
          mode={imageItemMode}
          viewMode="table"
          onClick={handleOnClick}
        />
      </Table.Td>
      <Table.Td>
        <Text size="sm" fw={500}>
          {image.name}
        </Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm">{image.format}</Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm"><ImageDimensions dimensions={image.dimensions}/></Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm"><ImageWeight image={image}/></Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm"><FormatedDate timestamp={image.fileDates.modificationDate}/></Text>
      </Table.Td>
    </Table.Tr>
  ));

  return (
    <>
      <StandardTable
        isScrollable={false}
        header={(
          <>
            <TableHeaderCell/>
            <TableHeaderCell>{t("field.name")}</TableHeaderCell>
            <TableHeaderCell>{t("field.format")}</TableHeaderCell>
            <TableHeaderCell>{t("field.dimensions")}</TableHeaderCell>
            <TableHeaderCell>{t("field.size")}</TableHeaderCell>
            <TableHeaderCell>{t("field.modifiedOn")}</TableHeaderCell>
          </>
        )}
      >
        {rows}
      </StandardTable>
      <div ref={ref} style={{ width: "100%", height: 20 }}/>
    </>
  );
}
