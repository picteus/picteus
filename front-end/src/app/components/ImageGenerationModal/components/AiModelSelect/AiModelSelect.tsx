import { type ReactElement, useMemo, useState } from "react";
import { CheckIcon, Combobox, Group, Input, InputBase, ScrollArea, Stack, Text, useCombobox } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Extension, ExtensionAiModel } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import ExtensionBadge from "../../../ExtensionBadge/ExtensionBadge.tsx";
import ExtensionIcon from "../../../ExtensionIcon/ExtensionIcon.tsx";


type ExtensionModelGroupType =
  {
    readonly extensionId: string;
    readonly extension?: Extension;
    readonly extensionName: string;
    readonly models: ExtensionAiModel[];
  };

type AiModelSelectPropsType =
  {
    readonly label: string;
    readonly placeholder: string;
    readonly models: readonly ExtensionAiModel[];
    readonly extensionsById: ReadonlyMap<string, Extension>;
    readonly value: string | null;
    readonly onChange: (modelKey: string | null) => void;
  };

export default function AiModelSelect({
  label,
  placeholder,
  models,
  extensionsById,
  value,
  onChange
}: AiModelSelectPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ searchQuery, setSearchQuery ] = useState<string>("");

  const combobox = useCombobox({
    onDropdownClose: () =>
    {
      combobox.resetSelectedOption();
      combobox.focusTarget();
      setSearchQuery("");
    },
    onDropdownOpen: () =>
    {
      combobox.focusSearchInput();
    }
  });

  const selectedModel = useMemo<ExtensionAiModel | undefined>(() =>
  {
    if (value === null)
    {
      return undefined;
    }
    return models.find(model => GenerationService.getModelKey(model.extensionId, model.technicalId) === value);
  }, [ models, value ]);

  const selectedExtension = selectedModel !== undefined ? extensionsById.get(selectedModel.extensionId) : undefined;

  const groupedModels = useMemo<ExtensionModelGroupType[]>(() =>
  {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const groupsMap = new Map<string, ExtensionModelGroupType>();

    for (const model of models)
    {
      const extension = extensionsById.get(model.extensionId);
      const extensionName = extension?.manifest.name ?? model.extensionId;

      if (normalizedQuery.length > 0)
      {
        const matchesQuery = model.name.toLowerCase().includes(normalizedQuery) === true
          || model.technicalId.toLowerCase().includes(normalizedQuery) === true
          || extensionName.toLowerCase().includes(normalizedQuery) === true
          || (model.comment?.toLowerCase().includes(normalizedQuery) ?? false);
        if (matchesQuery === false)
        {
          continue;
        }
      }

      let existingGroup = groupsMap.get(model.extensionId);
      if (existingGroup === undefined)
      {
        existingGroup = {
          extensionId: model.extensionId,
          extension,
          extensionName,
          models: []
        };
        groupsMap.set(model.extensionId, existingGroup);
      }
      existingGroup.models.push(model);
    }

    return [ ...groupsMap.values() ];
  }, [ models, extensionsById, searchQuery ]);

  return (
    <Combobox
      store={combobox}
      withinPortal={true}
      onOptionSubmit={(optionValue: string) =>
      {
        onChange(optionValue);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <InputBase
          label={label}
          component="button"
          type="button"
          pointer
          rightSection={<Combobox.Chevron/>}
          rightSectionPointerEvents="none"
          onClick={() => combobox.toggleDropdown()}
        >
          {selectedModel !== undefined ? (
            <Group gap="xs" wrap="nowrap" justify="space-between" w="100%" miw={0}>
              <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
                <ExtensionIcon idOrExtension={selectedExtension ?? selectedModel.extensionId} size="xs"/>
                <Text size="sm" truncate="end">
                  {selectedModel.name}
                </Text>
              </Group>
              <ExtensionBadge
                idOrExtension={selectedExtension ?? selectedModel.extensionId}
                size="sm"
                variant="light"
                color="gray"
              />
            </Group>
          ) : (
            <Input.Placeholder>{placeholder}</Input.Placeholder>
          )}
        </InputBase>
      </Combobox.Target>

      <Combobox.Dropdown>
        <Combobox.Search
          value={searchQuery}
          onChange={event => setSearchQuery(event.currentTarget.value)}
          placeholder={t("generation.composer.modelSearchPlaceholder")}
        />
        <Combobox.Options>
          <ScrollArea.Autosize mah={280} type="scroll">
            {groupedModels.length === 0 ? (
              <Combobox.Empty>{t("generation.composer.noModelsFound")}</Combobox.Empty>
            ) : (
              groupedModels.map(group => (
                <Stack key={group.extensionId} gap={2} pb="xs">
                  <Group gap={6} px="xs" pt="xs" pb={2} align="center" wrap="nowrap">
                    <ExtensionBadge
                      idOrExtension={group.extension ?? group.extensionId}
                      size="sm"
                      variant="light"
                      color="gray"
                    />
                  </Group>
                  {group.models.map(model =>
                  {
                    const modelKey = GenerationService.getModelKey(model.extensionId, model.technicalId);
                    const isSelected = modelKey === value;
                    return (
                      <Combobox.Option key={modelKey} value={modelKey} active={isSelected}>
                        <Group gap="xs" wrap="nowrap" align="flex-start" miw={0}>
                          <CheckIcon
                            className={Combobox.classes.optionsDropdownCheckIcon}
                            style={{
                              visibility: isSelected === true ? undefined : "hidden",
                              flexShrink: 0,
                              marginTop: 4
                            }}
                          />
                          <Stack gap={2} miw={0} flex={1}>
                            <Text size="sm" fw={isSelected === true ? 600 : 400} truncate="end">
                              {model.name}
                            </Text>
                            {model.comment !== undefined && model.comment.length > 0 && (
                              <Text size="xs" c="dimmed" lineClamp={2}>
                                {model.comment}
                              </Text>
                            )}
                          </Stack>
                        </Group>
                      </Combobox.Option>
                    );
                  })}
                </Stack>
              ))
            )}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
