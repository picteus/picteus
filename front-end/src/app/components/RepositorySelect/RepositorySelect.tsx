import { type FocusEventHandler, type ReactElement, useMemo, useState } from "react";
import {
  CheckIcon,
  CloseButton,
  Combobox,
  Group,
  Input,
  InputBase,
  type MantineSpacing,
  ScrollArea,
  type StyleProp,
  Text,
  useCombobox
} from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Repository } from "@picteus/ws-client";

import { useRepositories } from "app/hooks";
import { RepositoriesService } from "app/services";

import Common from "../Common/Common.ts";
import RepositoryIcon from "../RepositoryIcon/RepositoryIcon.tsx";
import RepositoryIdentity from "../RepositoryIdentity/RepositoryIdentity.tsx";


const DROPDOWN_MAX_HEIGHT = 280;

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
    readonly onBlur?: FocusEventHandler<HTMLButtonElement>;
    readonly onFocus?: FocusEventHandler<HTMLButtonElement>;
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
  const [ searchQuery, setSearchQuery ] = useState<string>("");

  const combobox = useCombobox({
    onDropdownClose: (): void =>
    {
      combobox.resetSelectedOption();
      combobox.focusTarget();
      setSearchQuery("");
    },
    onDropdownOpen: (): void =>
    {
      combobox.focusSearchInput();
    }
  });

  const selectedRepository = useMemo<Repository | undefined>(
    () => (value !== null ? repositories.find(repository => repository.id === value) : undefined),
    [ repositories, value ]
  );

  const filteredRepositories = useMemo<readonly Repository[]>(() =>
  {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return repositories.filter(repository => RepositoriesService.matchesSearch(repository, normalizedQuery) === true);
  }, [ repositories, searchQuery ]);

  const shouldShowClearButton = clearable === true && selectedRepository !== undefined && disabled !== true;

  return (
    <Combobox
      store={combobox}
      withinPortal={true}
      disabled={disabled}
      onOptionSubmit={(optionValue: string): void =>
      {
        onChange(optionValue);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <InputBase
          id={id}
          label={label}
          description={description}
          required={required}
          disabled={disabled}
          mb={mb}
          component="button"
          type="button"
          pointer
          rightSection={shouldShowClearButton === true ? (
            <CloseButton
              size="sm"
              onMouseDown={event => event.preventDefault()}
              onClick={event =>
              {
                event.stopPropagation();
                onChange(null);
              }}
            />
          ) : (
            <Combobox.Chevron/>
          )}
          rightSectionPointerEvents={shouldShowClearButton === true ? "all" : "none"}
          onClick={() => combobox.toggleDropdown()}
          onBlur={onBlur}
          onFocus={onFocus}
        >
          {selectedRepository !== undefined ? (
            <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
              <RepositoryIcon repository={selectedRepository} size="xs"/>
              <Text size="sm" truncate="end">
                {selectedRepository.name}
              </Text>
            </Group>
          ) : (
            <Input.Placeholder>{placeholder ?? t("widgets.repositoryPlaceHolder")}</Input.Placeholder>
          )}
        </InputBase>
      </Combobox.Target>

      <Combobox.Dropdown>
        <Combobox.Search
          value={searchQuery}
          onChange={event => setSearchQuery(event.currentTarget.value)}
          leftSection={<IconSearch size={Common.IconXSmallSize}/>}
          placeholder={t("catalog.searchNamesAndComments")}
        />
        <Combobox.Options>
          <ScrollArea.Autosize mah={DROPDOWN_MAX_HEIGHT} type="scroll">
            {filteredRepositories.length === 0 ? (
              <Combobox.Empty>{t("filters.noMatching")}</Combobox.Empty>
            ) : (
              filteredRepositories.map(repository =>
              {
                const isSelected = repository.id === value;
                return (
                  <Combobox.Option key={repository.id} value={repository.id} active={isSelected}>
                    <Group gap="xs" wrap="nowrap" align="flex-start" miw={0}>
                      <CheckIcon
                        className={Combobox.classes.optionsDropdownCheckIcon}
                        style={{
                          visibility: isSelected === true ? undefined : "hidden",
                          flexShrink: 0,
                          marginTop: 4
                        }}
                      />
                      <RepositoryIdentity
                        repository={repository}
                        description={repository.comment}
                        size="sm"
                      />
                    </Group>
                  </Combobox.Option>
                );
              })
            )}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
