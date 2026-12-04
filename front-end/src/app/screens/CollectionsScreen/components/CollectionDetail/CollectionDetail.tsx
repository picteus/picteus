import { type ReactElement, useEffect, useState } from "react";
import { Badge, NumberFormatter, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection, ImageSummary, SearchSortingProperty } from "@picteus/ws-client";

import { ToastService } from "utils";
import { ImageService } from "app/services";
import { DetailList, FormatedDate, ImageThumbnailStrip, LoadingView } from "app/components";


type CollectionDetailType = {
  collection: Collection;
};

export default function CollectionDetail({ collection }: CollectionDetailType): ReactElement
{
  const [ t ] = useTranslation();
  const [ images, setImages ] = useState<ImageSummary[]>([]);
  const [ totalCount, setTotalCount ] = useState<number>(0);
  const [ loading, setLoading ] = useState<boolean>(false);

  useEffect(() =>
  {
    if (collection)
    {
      void fetchCollectionDetails();
    }
  }, [ collection ]);

  async function fetchCollectionDetails(): Promise<void>
  {
    setLoading(true);
    try
    {
      const result = await ImageService.searchSummaries({
        filter: {
          ...collection.filter,
          sorting: { property: SearchSortingProperty.ModificationDate, isAscending: false }
        },
        range: { take: 10 }
      });
      setImages(result.items);
      setTotalCount(result.totalCount);
    }
    catch (error)
    {
      ToastService.apiCallError(error);
    }
    finally
    {
      setLoading(false);
    }
  }

  function renderImageStack(): ReactElement
  {
    if (images.length === 0)
    {
      return <Text c="dimmed">{t("emptyImages.title")}</Text>;
    }

    return (
      <ImageThumbnailStrip
        images={images}
        edge={80}
        gap={-40}
        fit="cover"
        radius="md"
      />
    );
  }

  return (
    <LoadingView visible={loading}>
      <DetailList
        orientation="vertical"
        items={[
          {
            label: t("field.createdOn"),
            value: <FormatedDate timestamp={collection.creationDate}/>
          },
          {
            label: t("field.modifiedOn"),
            value: <FormatedDate timestamp={collection.modificationDate}/>
          },
          {
            label: t("field.imageCount"),
            value: (
              <Badge size="lg" variant="light" mt={4}>
                <NumberFormatter value={totalCount} thousandSeparator/>
              </Badge>
            )
          },
          {
            label: t("collectionDetail.latestImages"),
            value: renderImageStack()
          }
        ]}
      />
    </LoadingView>
  );
}
