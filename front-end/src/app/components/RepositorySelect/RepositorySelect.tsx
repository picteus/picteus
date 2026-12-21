import { type FocusEventHandler, type ReactElement, useCallback, useMemo } from "react";
import {
  CheckIcon,
  Combobox,
  type ComboboxItem,
  type ComboboxLikeRenderOptionInput,
  Group,
  type MantineSpacing,
  Select,
  type SelectProps,
  type StyleProp
} from "@mantine/core";
import { useTranslation } from "react-i18next";

import { useRepositories } from "app/hooks";
import RepositoryIcon from "../RepositoryIcon/RepositoryIcon.tsx";
import RepositoryIdentity from "../RepositoryIdentity/RepositoryIdentity.tsx";


type RepositorySelectPropsType =
  {
    readonly id?: string;
    readonly label?: string;
    readonly description?: string;
    readonly placeholder?: string;
    readonly required?: boolean;
    readonly disabled?: boolean;
    readonly clearable?: boolean;
    readonly mb?: StyleProp<MantineSpacing>;
    readonly value: string | null;
    readonly onChange: (repositoryId: string | null) => void;
    readonly onBlur?: FocusEventHandler<HTMLInputElement>;
    readonly onFocus?: FocusEventHandler<HTMLInputElement>;
  };

export default function RepositorySelect({
  id,
  label,
  description,
  placeholder,
  required,
  disabled,
  clearable = true,
  mb,
  value,
  onChange,
  onBlur,
  onFocus
}: RepositorySelectPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: repositories = [] } = useRepositories();

  const selectData = useMemo(
    () => repositories.map(repository => ({ value: repository.id, label: repository.name })),
    [ repositories ]
  );

  const selectedRepository = useMemo(
    () => (value !== null ? repositories.find(repository => repository.id === value) : undefined),
    [ repositories, value ]
  );

  const renderOption: SelectProps["renderOption"] = useCallback(
    (item: ComboboxLikeRenderOptionInput<ComboboxItem>): ReactElement | null =>
    {
      const repository = repositories.find(candidate => candidate.id === item.option.value);
      if (repository === undefined)
      {
        return null;
      }

      return (
        <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
          {item.checked === true && <CheckIcon className={Combobox.classes.optionsDropdownCheckIcon}/>}
          <RepositoryIdentity
            repository={repository}
            description={repository.comment}
            size="sm"
          />
        </Group>
      );
    },
    [ repositories ]
  );

  return (
    <Select
      id={id}
      label={label}
      description={description}
      placeholder={placeholder ?? t("widgets.repositoryPlaceHolder")}
      required={required}
      disabled={disabled}
      clearable={clearable}
      mb={mb}
      data={selectData}
      value={value}
      onChange={updatedValue => onChange(typeof updatedValue === "string" ? updatedValue : null)}
      onBlur={onBlur}
      onFocus={onFocus}
      leftSection={selectedRepository !== undefined ? <RepositoryIcon repository={selectedRepository}/> : undefined}
      renderOption={renderOption}
      searchable
      withCheckIcon
      withAlignedLabels
      nothingFoundMessage={t("filters.noMatching")}
      scrollAreaProps={{
        scrollbars: "y",
        styles: {
          content: {
            display: "block",
            minWidth: 0,
            width: "100%"
          }
        }
      }}
      styles={{
        option: {
          minWidth: 0,
          overflow: "hidden"
        }
      }}
    />
  );
}
