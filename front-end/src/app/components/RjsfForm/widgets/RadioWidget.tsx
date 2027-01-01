import { type ReactElement } from "react";
import { Chip, Flex, Input } from "@mantine/core";
import { optionId, useOptionFocusHandlers, type WidgetProps } from "@rjsf/utils";

import useSingleChoiceEnumWidget from "./useSingleChoiceEnumWidget.ts";


export default function RadioWidget({
  id,
  value,
  required,
  disabled,
  readonly,
  autofocus,
  label,
  hideLabel,
  schema,
  options,
  rawErrors,
  hideError,
  onChange,
  onBlur,
  onFocus
}: WidgetProps): ReactElement
{
  const {
    fieldLabel,
    fieldDescription,
    errorMessage,
    isFieldDisabled,
    selectedEncodedValue,
    items,
    handleChange
  } = useSingleChoiceEnumWidget({
    value,
    disabled,
    readonly,
    autofocus,
    label,
    hideLabel,
    schema,
    options,
    rawErrors,
    hideError,
    onChange
  });

  const { focusHandlers, blurHandlers } = useOptionFocusHandlers({ id, options, onFocus, onBlur });
  const isColumnLayout = options.inline === false;

  // Allows clearing an optional radio selection by clicking the already-selected chip
  function handleChipClick(clickedEncodedValue: string): void
  {
    if (isFieldDisabled === false && required !== true && clickedEncodedValue === selectedEncodedValue)
    {
      onChange(options.emptyValue ?? undefined);
    }
  }

  return (
    <Input.Wrapper
      id={id}
      label={fieldLabel}
      description={fieldDescription}
      error={errorMessage}
      required={required}
    >
      <Chip.Group multiple={false} value={selectedEncodedValue ?? null} onChange={handleChange}>
        <Flex
          mt="xs"
          direction={isColumnLayout === true ? "column" : "row"}
          align={isColumnLayout === true ? "flex-start" : "center"}
          gap="xs"
          wrap="wrap"
        >
          {items.map((item, index) => (
            <Chip
              key={item.encodedValue}
              id={optionId(id, index)}
              value={item.encodedValue}
              variant="outline"
              size="sm"
              radius="xl"
              disabled={item.isDisabled}
              autoFocus={item.isAutofocus}
              onClick={() => handleChipClick(item.encodedValue)}
              onBlur={blurHandlers[index]}
              onFocus={focusHandlers[index]}
            >
              {item.label}
            </Chip>
          ))}
        </Flex>
      </Chip.Group>
    </Input.Wrapper>
  );
}
