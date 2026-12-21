import React, { ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Flex, Stack, Table, Text, Title } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";

import { Image } from "@picteus/ws-client";

import { EventInformationType, LogType, SocketEventType } from "types";
import { ToastService } from "utils";
import { useBatchedSocketEvents } from "app/context";
import { useConfirmAction, useImageDetailModal } from "app/hooks";
import { EventService, ImageService, StorageService } from "app/services";
import {
  Common,
  Container,
  EmptyResults,
  EntityIcons,
  EntityVisual,
  ExtensionIcon,
  FormatedDate,
  StackableScreen,
  StandardTable,
  TableHeaderCell
} from "app/components";


type TableRowDisplayType = {
  readonly log: LogType;
};

function ActivityContent(): ReactElement
{
  const [ t ] = useTranslation();
  const openImageDetailModal = useImageDetailModal();
  const confirmAction = useConfirmAction();
  const [ rows, setRows ] = useState<TableRowDisplayType[]>([]);
  const [ imageIllustrationUrls, setImageIllustrationUrls ] = useState<Record<string, string>>({});
  const [ isDeleting, setIsDeleting ] = useState<boolean>(false);
  const imageIllustrationUrlPromises = useRef<Map<string, Promise<string | undefined>>>(new Map());
  const [ pagination, setPagination ] = useState({ currentPage: 1, pageSize: StorageService.getActivityLogsBatchSize() });
  const startIndex = (pagination.currentPage - 1) * pagination.pageSize;
  const endIndex = startIndex + pagination.pageSize;
  const paginatedRows = useMemo(() => rows.slice(startIndex, endIndex), [ endIndex, rows, startIndex ]);

  const load = useCallback(async (isReplace: boolean): Promise<void> =>
  {
    const events: SocketEventType[] = await EventService.getSocketEvents();
    const loadedRows: TableRowDisplayType[] = events.map(socketEvent => ({ log: EventService.computeLog(socketEvent) }));
    if (isReplace === true)
    {
      setRows(loadedRows);
      return;
    }

    setRows(previousRows =>
    {
      if (previousRows.length === 0)
      {
        return loadedRows;
      }
      const loadedIds = new Set<string>(loadedRows.map(row => row.log.id));
      const extraLiveRows = previousRows.filter(row => loadedIds.has(row.log.id) === false);
      if (extraLiveRows.length === 0)
      {
        return loadedRows;
      }
      return [ ...extraLiveRows, ...loadedRows ].sort((row1, row2) => row2.log.milliseconds - row1.log.milliseconds);
    });
  }, []);

  const { clear: clearPendingSocketEvents } = useBatchedSocketEvents((events: readonly EventInformationType[]) =>
  {
    // We sort the new batch newest-first and prepend only unseen rows so initial IndexedDB loads never duplicate live events
    const sortedNewEvents = [ ...events ].sort((event1, event2) => event2.milliseconds - event1.milliseconds);
    const newRows: TableRowDisplayType[] = sortedNewEvents.map(socketEvent => ({ log: EventService.computeLog(socketEvent) }));

    setRows(previousRows =>
    {
      const existingIds = new Set<string>(previousRows.map(row => row.log.id));
      const unseenRows: TableRowDisplayType[] = [];
      for (const newRow of newRows)
      {
        if (existingIds.has(newRow.log.id) === false)
        {
          existingIds.add(newRow.log.id);
          unseenRows.push(newRow);
        }
      }
      if (unseenRows.length === 0)
      {
        return previousRows;
      }
      return [ ...unseenRows, ...previousRows ];
    });
  });

  useEffect(() =>
  {
    let isCurrentPage = true;

    async function loadImageIllustrationUrls(): Promise<void>
    {
      const illustrationUrlEntries = await Promise.all(rows.slice(startIndex, endIndex).flatMap(row =>
      {
        if (row.log.entity?.type !== "image")
        {
          return [];
        }

        const imageId = String(row.log.entity.id);
        let imageIllustrationUrlPromise = imageIllustrationUrlPromises.current.get(imageId);
        if (imageIllustrationUrlPromise === undefined)
        {
          imageIllustrationUrlPromise = ImageService.get({ id: imageId })
            .then(image => ImageService.getImageSrc(image.url, Common.ToastIconEdge, Common.ToastIconEdge))
            .catch((error: unknown) =>
            {
              console.warn(`Failed to load the thumbnail for the image with id '${imageId}'`, error);
              return undefined;
            });
          imageIllustrationUrlPromises.current.set(imageId, imageIllustrationUrlPromise);
        }

        return [ imageIllustrationUrlPromise.then(illustrationUrl => ({ imageId, illustrationUrl })) ];
      }));

      if (isCurrentPage === true)
      {
        setImageIllustrationUrls(previousIllustrationUrls =>
        {
          const nextIllustrationUrls = { ...previousIllustrationUrls };
          for (const illustrationUrlEntry of illustrationUrlEntries)
          {
            if (illustrationUrlEntry.illustrationUrl !== undefined)
            {
              nextIllustrationUrls[illustrationUrlEntry.imageId] = illustrationUrlEntry.illustrationUrl;
            }
          }
          return nextIllustrationUrls;
        });
      }
    }

    void loadImageIllustrationUrls();
    return () =>
    {
      isCurrentPage = false;
    };
  }, [ endIndex, rows, startIndex ]);

  useEffect(() =>
  {
    void load(false);
  }, [ load ]);

  async function handleDeleteAllSocketEvents(): Promise<void>
  {
    setIsDeleting(true);
    try
    {
      clearPendingSocketEvents();
      await EventService.deleteAllSocketEvents();
      setPagination(previousPagination =>
      {
        return { ...previousPagination, currentPage: 1 };
      });
      await load(true);
      ToastService.success(t("activityScreen.successDelete"));
    }
    catch (_error)
    {
      ToastService.failure(t("activityScreen.errorDelete"));
    }
    finally
    {
      setIsDeleting(false);
    }
  }

  function handleOnDeleteAllClick(): void
  {
    confirmAction({
      options: {
        title: t("activityScreen.confirmDeleteTitle"),
        message: t("activityScreen.confirmDeleteMessage")
      },
      onConfirm: () =>
      {
        void handleDeleteAllSocketEvents();
      }
    });
  }

  function handleOnPaginationChange(newPage: number): void
  {
    setPagination(previousPagination =>
    {
      return { ...previousPagination, currentPage: newPage };
    });
  }

  function handleOnPageSizeChange(newPageSize: number): void
  {
    StorageService.setActivityLogsBatchSize(newPageSize);
    setPagination({ currentPage: 1, pageSize: newPageSize });
  }

  const handleEntityVisualClick = useCallback(async (imageId: string): Promise<void> =>
  {
    let image: Image;
    try
    {
      image = await ImageService.get({ id: imageId });
    }
    catch (error)
    {
      return ToastService.apiCallError(error);
    }

    openImageDetailModal({
      image,
      viewMode: "masonry"
    });
  }, [ openImageDetailModal ]);

  const renderedRows = useMemo(() => paginatedRows?.map(row =>
  {
    const entity = row.log.entity;
    const imageId = entity?.type === "image" ? String(entity.id) : undefined;
    const illustrationUrl = imageId === undefined ? undefined : imageIllustrationUrls[imageId];
    return (
      <Table.Tr key={row.log.id}>
        <Table.Td w={160}>
          <Text size="sm"><FormatedDate timestamp={row.log.milliseconds}/></Text>
        </Table.Td>
        <Table.Td w={60}>
          {row.log.extensionId ?
            <ExtensionIcon idOrExtension={row.log.extensionId} size="xs" withTooltip/>
            :
            (<Text size="md">
              {row.log.extensionId ?? t("field.noValue")}
            </Text>)}
        </Table.Td>
        <Table.Td w={80}>
          <Badge
            style={{ flexShrink: 0 }}
            size="sm"
            color={EventService.computeLogLevelColor(row.log.level)}
          >
            {row.log.level}
          </Badge>
        </Table.Td>
        <Table.Td w={Common.ToastIconEdge}>
          {imageId !== undefined && illustrationUrl !== undefined &&
            <EntityVisual
              illustrationUri={illustrationUrl}
              isCompact={true}
              onClick={() =>
              {
                void handleEntityVisualClick(imageId);
              }}
            />}
        </Table.Td>
        <Table.Td>
          <Text size="md">{row.log.text}</Text>
        </Table.Td>
      </Table.Tr>
    );
  }), [ handleEntityVisualClick, imageIllustrationUrls, paginatedRows, t ]);

  function renderTable(): ReactElement
  {
    return (
      <StandardTable
        header={(
          <>
            <TableHeaderCell>{t("field.date")}</TableHeaderCell>
            <TableHeaderCell>{t("field.extension")}</TableHeaderCell>
            <TableHeaderCell>{t("field.logLevel")}</TableHeaderCell>
            <TableHeaderCell/>
            <TableHeaderCell>{t("field.message")}</TableHeaderCell>
          </>
        )}
        isEmpty={rows.length === 0}
        pagination={{
          currentPage: pagination.currentPage,
          pageSize: pagination.pageSize,
          totalCount: rows.length,
          onPageChange: handleOnPaginationChange,
          onPageSizeChange: handleOnPageSizeChange
        }}
        emptyResults={
          <EmptyResults
            icon={EntityIcons.activity}
            description={t("activityScreen.emptyActivity.description")}
            title={t("activityScreen.emptyActivity.title")}
          />
        }
      >
        {renderedRows}
      </StandardTable>
    );
  }

  return (
    <Container>
      <Stack gap="lg" h="100%">
        <Flex justify="space-between" align="center">
          <Title>{t("activityScreen.title")}</Title>
          <Button
            leftSection={<IconTrash size={20}/>}
            color="red"
            variant="light"
            disabled={rows.length === 0}
            loading={isDeleting}
            onClick={handleOnDeleteAllClick}
          >
            {t("button.clearAll")}
          </Button>
        </Flex>
        {renderTable()}
      </Stack>
    </Container>
  );
}

export default function ActivityScreen(): ReactElement
{
  return (
    <StackableScreen screen="activity">
      <ActivityContent/>
    </StackableScreen>
  );
}
