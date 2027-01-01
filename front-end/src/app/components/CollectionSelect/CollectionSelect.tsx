import { type FocusEventHandler, type ReactElement, useCallback, useMemo, useState } from "react";
import {
  CheckIcon,
  Combobox,
  type ComboboxItem,
  type ComboboxLikeRenderOptionInput,
  type ComboboxProps,
  Group,
  type OptionsFilter,
  Select,
  type SelectProps
} from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Collection } from "@picteus/ws-client";

import { useCollections, useCollectionsSummaries } from "app/hooks";
import { CollectionService } from "app/services";

import CollectionIcon from "../CollectionIcon/CollectionIcon.tsx";
import CollectionIdentity from "../CollectionIdentity/CollectionIdentity.tsx";
import {
  COMBOBOX_OPTION_TRUNCATION_STYLES,
  FLOATING_DROPDOWN_MAX_HEIGHT,
  SCROLL_AREA_BLOCK_CONTENT_STYLES,
  useFloatingHeightMiddlewares
} from "../FloatingDropdown/FloatingDropdown.ts";


type CollectionSelectPropsType = {
  readonly collections?: readonly Collection[];
  readonly id?: string;
  readonly label?: string;
  readonly description?: string;
  readonly error?: string;
  readonly placeholder?: string;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly value: string | null;
  readonly comboboxProps?: ComboboxProps;
  readonly onChange: (value: string | null, option: ComboboxItem) => void;
  readonly onBlur?: FocusEventHandler<HTMLInputElement>;
  readonly onFocus?: FocusEventHandler<HTMLInputElement>;
};

export default function CollectionSelect({
  collections,
  id,
  label,
  description,
  error,
  placeholder,
  required,
  disabled,
  value,
  comboboxProps,
  onChange,
  onBlur,
  onFocus
}: CollectionSelectPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: fetchedCollections = [] } = useCollections();
  const [ isDropdownOpened, setIsDropdownOpened ] = useState<boolean>(false);
  const { targetRef, middlewares } = useFloatingHeightMiddlewares();

  const resolvedCollections = collections ?? fetchedCollections;

  const { summariesById } = useCollectionsSummaries(isDropdownOpened === true ? resolvedCollections : []);

  const collectionsById = useMemo(
    () => new Map<string, Collection>(resolvedCollections.map(collection => [ collection.id.toString(), collection ])),
    [ resolvedCollections ]
  );

  const data = useMemo(
    () => resolvedCollections.map(collection => ({ value: collection.id.toString(), label: collection.name })),
    [ resolvedCollections ]
  );

  const selectedCollection = value !== null ? collectionsById.get(value) : undefined;

  const renderSelectOption: SelectProps["renderOption"] = useCallback(
    (item: ComboboxLikeRenderOptionInput<ComboboxItem>): ReactElement | null =>
    {
      const collection = collectionsById.get(item.option.value);
      if (collection === undefined)
      {
        return null;
      }

      const summary = summariesById.get(collection.id);
      return (
        <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
          {item.checked === true && <CheckIcon className={Combobox.classes.optionsDropdownCheckIcon}/>}
          <CollectionIdentity
            collection={collection}
            previewImages={summary?.items}
            isLoadingPreviews={summary?.isLoading === true}
            imageCount={summary?.totalCount}
            description={collection.comment}
            size="sm"
          />
        </Group>
      );
    },
    [ collectionsById, summariesById ]
  );

  const filterOptions: OptionsFilter = useCallback(
    ({ options, search }) =>
    {
      const normalizedSearch = search.trim().toLowerCase();
      if (normalizedSearch.length === 0)
      {
        return options;
      }
      return (options as ComboboxItem[]).filter(option =>
      {
        const collection = collectionsById.get(option.value);
        return collection !== undefined && CollectionService.matchesSearch(collection, normalizedSearch) === true;
      });
    },
    [ collectionsById ]
  );

  return (
    <Select
      ref={targetRef}
      id={id}
      label={label}
      description={description}
      error={error}
      placeholder={placeholder ?? t("widgets.collectionPlaceHolder")}
      leftSection={selectedCollection !== undefined ? <CollectionIcon collection={selectedCollection}/> : undefined}
      renderOption={renderSelectOption}
      filter={filterOptions}
      data={data}
      value={value}
      required={required}
      disabled={disabled}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={onFocus}
      onDropdownOpen={() => setIsDropdownOpened(true)}
      onDropdownClose={() => setIsDropdownOpened(false)}
      comboboxProps={{ middlewares, ...comboboxProps }}
      allowDeselect={false}
      withCheckIcon
      withAlignedLabels
      searchable
      nothingFoundMessage={t("filters.noMatching")}
      scrollAreaProps={{
        mah: FLOATING_DROPDOWN_MAX_HEIGHT,
        scrollbars: "y",
        styles: SCROLL_AREA_BLOCK_CONTENT_STYLES
      }}
      styles={COMBOBOX_OPTION_TRUNCATION_STYLES}
    />
  );
}
