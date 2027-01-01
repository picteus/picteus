import { type ReactElement, useMemo } from "react";
import { Box, Input, SegmentedControl, type SegmentedControlItem } from "@mantine/core";
import { type WidgetProps } from "@rjsf/utils";

import useSingleChoiceEnumWidget from "./useSingleChoiceEnumWidget.ts";
import { createWidgetFocusHandlers } from "./widgetUtils.ts";


export default function SegmentedWidget({
  id,
  htmlName,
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

  const focusHandlers = createWidgetFocusHandlers(id, value, onFocus, onBlur);

  const data = useMemo<SegmentedControlItem[]>(() =>
    items.map(item => ({
      value: item.encodedValue,
      label: item.label,
      disabled: item.isDisabled
    })),
  [ items ]);

  return (
    <Input.Wrapper
      id={id}
      label={fieldLabel}
      description={fieldDescription}
      error={errorMessage}
      required={required}
    >
      <Box mt="xs">
        <SegmentedControl
          id={id}
          name={htmlName || id}
          size="xs"
          data={data}
          value={selectedEncodedValue ?? ""}
          disabled={isFieldDisabled}
          onChange={handleChange}
          onBlur={focusHandlers.onBlur}
          onFocus={focusHandlers.onFocus}
        />
      </Box>
    </Input.Wrapper>
  );
}
