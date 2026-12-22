import { type ReactElement, useMemo, useState } from "react";
import { Box, Button, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useTranslation } from "react-i18next";

import { Collection as PicteusCollection, SearchFilter } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useModalContext } from "app/context";
import { useCollections, useCreateCollectionMutation, useUpdateCollectionMutation } from "app/hooks";
import { CollectionService, FiltersService } from "app/services";

import ModalActions from "../ModalActions/ModalActions.tsx";


const FORM_ID = "add-or-update-collection-form";

type CollectionFormModeType = "create" | "rename" | "duplicate";

type AddOrUpdateCollectionPropsType = {
  readonly collection?: PicteusCollection;
  readonly searchFilter?: SearchFilter;
  readonly mode?: CollectionFormModeType;
  readonly imageCount?: number;
  readonly onSuccess?: (collection: PicteusCollection) => void;
};

export default function AddOrUpdateCollection({
  collection,
  searchFilter,
  mode,
  imageCount,
  onSuccess
}: AddOrUpdateCollectionPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const [ isSubmitting, setIsSubmitting ] = useState<boolean>(false);
  const { data: existingCollections = [] } = useCollections();
  const createCollectionMutation = useCreateCollectionMutation();
  const updateCollectionMutation = useUpdateCollectionMutation();

  const resolvedMode: CollectionFormModeType = mode ?? (collection !== undefined ? "rename" : "create");

  const initialName = useMemo<string>(() =>
  {
    if (resolvedMode === "duplicate" && collection !== undefined)
    {
      return CollectionService.computeDuplicateName(
        collection.name,
        existingCollections.map(existingCollection => existingCollection.name)
      );
    }
    return collection?.name ?? "";
  }, [ collection, existingCollections, resolvedMode ]);

  const normalizedExistingNames = useMemo<Map<string, number>>(() =>
  {
    const map = new Map<string, number>();
    for (const existingCollection of existingCollections)
    {
      map.set(existingCollection.name.trim().toLowerCase(), existingCollection.id);
    }
    return map;
  }, [ existingCollections ]);

  function validateName(value: string): string | null
  {
    const trimmed = value.trim();
    if (trimmed.length === 0)
    {
      return t("fieldError.empty");
    }

    const matchingId = normalizedExistingNames.get(trimmed.toLowerCase());
    if (matchingId !== undefined && (resolvedMode !== "rename" || matchingId !== collection?.id))
    {
      return t("addOrUpdateCollectionModal.duplicateNameError");
    }

    return null;
  }

  const form = useForm({
    initialValues: {
      name: initialName,
      comment: collection?.comment ?? ""
    },
    validateInputOnChange: [ "name" ],
    validate: {
      name: validateName
    }
  });

  async function handleOnSubmit(values: typeof form.values): Promise<void>
  {
    setIsSubmitting(true);
    try
    {
      let savedCollection: PicteusCollection;
      const trimmedName = values.name.trim();
      if (resolvedMode === "rename" && collection !== undefined)
      {
        // We keep searchFilter undefined when renaming so the collection's saved filter or image list is preserved.
        savedCollection = await updateCollectionMutation.mutateAsync({
          id: collection.id,
          name: trimmedName,
          searchFilter,
          comment: values.comment
        });
        ToastService.success(t("addOrUpdateCollectionModal.successUpdate"));
      }
      else if (resolvedMode === "duplicate" && collection !== undefined)
      {
        savedCollection = await createCollectionMutation.mutateAsync({
          name: trimmedName,
          searchFilter: collection.filter,
          comment: values.comment
        });
        ToastService.success(t("addOrUpdateCollectionModal.successDuplicate"));
      }
      else
      {
        savedCollection = await createCollectionMutation.mutateAsync({
          name: trimmedName,
          searchFilter: searchFilter ?? FiltersService.defaultFilter,
          comment: values.comment
        });
        ToastService.success(t("addOrUpdateCollectionModal.successAdd"));
      }
      onSuccess?.(savedCollection);
      modalContext?.closeModal(true);
    }
    catch (error)
    {
      ToastService.apiCallError(error);
    }
    finally
    {
      setIsSubmitting(false);
    }
  }

  const isPending = isSubmitting || createCollectionMutation.isPending || updateCollectionMutation.isPending;
  const hasNameValidationError = validateName(form.values.name) !== null;

  const duplicateHint = useMemo<string | undefined>(() =>
  {
    if (resolvedMode !== "duplicate" || collection === undefined)
    {
      return undefined;
    }
    if (CollectionService.isManual(collection) === true)
    {
      return t("addOrUpdateCollectionModal.duplicateHintManual", { count: imageCount ?? 0 });
    }
    return t("addOrUpdateCollectionModal.duplicateHintSmart");
  }, [ collection, imageCount, resolvedMode, t ]);

  return (
    <Box p="sm">
      <form id={FORM_ID} onSubmit={form.onSubmit(handleOnSubmit)}>
        <Stack gap="sm">
          {duplicateHint !== undefined && (
            <Text size="sm" c="dimmed">
              {duplicateHint}
            </Text>
          )}
          <TextInput
            label={t("field.name")}
            required
            data-autofocus
            placeholder={t("addOrUpdateCollectionModal.namePlaceholder")}
            {...form.getInputProps("name")}
          />
          <Textarea
            label={t("field.comment")}
            placeholder={t("addOrUpdateCollectionModal.commentPlaceholder")}
            autosize
            minRows={2}
            maxRows={4}
            {...form.getInputProps("comment")}
          />
          <ModalActions isBusy={isPending}>
            <Button
              type="submit"
              form={FORM_ID}
              loading={isPending}
              disabled={isPending || hasNameValidationError}
            >
              {t(resolvedMode === "duplicate" ? "addOrUpdateCollectionModal.duplicateButton" : "button.save")}
            </Button>
          </ModalActions>
        </Stack>
      </form>
    </Box>
  );
}
