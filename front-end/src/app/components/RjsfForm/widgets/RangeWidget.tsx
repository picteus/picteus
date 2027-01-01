import { type ReactElement, useMemo } from "react";
import { Group, Input, NumberInput, Slider, Stack } from "@mantine/core";
import { type WidgetProps } from "@rjsf/utils";

import { createWidgetFocusHandlers, formatWidgetError } from "./widgetUtils.ts";


const VALUE_INPUT_STYLES = {
  input: {
    textAlign: "center",
    fontWeight: 500
  }
} as const;

export default function RangeWidget({
  id,
  value,
  required,
  disabled,
  readonly,
  onChange,
  onBlur,
  onFocus,
  schema,
  label,
  hideLabel,
  options,
  rawErrors,
  hideError,
  autofocus
}: WidgetProps): ReactElement
{
  const minimumValue: number = typeof options.min === "number" ? options.min : (typeof schema.minimum === "number" ? schema.minimum : 0);
  const maximumValue: number = typeof options.max === "number" ? options.max : (typeof schema.maximum === "number" ? schema.maximum : 100);
  const isInteger = schema.type === "integer";
  const stepValue: number = useMemo(() =>
  {
    if (typeof options.step === "number")
    {
      return options.step;
    }
    if (typeof schema.multipleOf === "number")
    {
      return schema.multipleOf;
    }
    if (isInteger === true)
    {
      return 1;
    }
    const rangeSpan = Math.abs(maximumValue - minimumValue);
    if (rangeSpan <= 1)
    {
      return 0.01;
    }
    if (rangeSpan <= 10)
    {
      return 0.1;
    }
    return 1;
  }, [ isInteger, maximumValue, minimumValue, options.step, schema.multipleOf ]);

  const decimalScale: number = useMemo(() =>
  {
    if (isInteger === true)
    {
      return 0;
    }
    const stepText = stepValue.toString();
    if (stepText.includes(".") === true)
    {
      return stepText.split(".")[1].length;
    }
    return 2;
  }, [ isInteger, stepValue ]);

  const customMarks = Array.isArray(options.marks) === true ? options.marks : undefined;
  const focusHandlers = createWidgetFocusHandlers(id, value, onFocus, onBlur);

  function handleNumberInputChange(updatedValue: string | number): void
  {
    if (updatedValue === "" || updatedValue === undefined || updatedValue === null)
    {
      onChange(options.emptyValue ?? undefined);
      return;
    }
    const numericValue = typeof updatedValue === "number" ? updatedValue : Number(updatedValue);
    if (Number.isNaN(numericValue) === false)
    {
      onChange(numericValue);
    }
  }

  function handleSliderChange(updatedValue: number): void
  {
    onChange(updatedValue);
  }

  function handleSliderChangeEnd(updatedValue: number): void
  {
    if (id.length > 0 && onBlur !== undefined)
    {
      onBlur(id, updatedValue);
    }
  }

  function formatSliderLabel(sliderValue: number): string
  {
    return isInteger === true ? `${sliderValue}` : sliderValue.toFixed(decimalScale);
  }

  const errorMessage = formatWidgetError(rawErrors, hideError);
  const numericCurrentValue = typeof value === "number" ? value : undefined;
  const sliderCurrentValue = numericCurrentValue ?? (typeof schema.default === "number" ? schema.default : minimumValue);
  const fieldLabel = hideLabel === true ? undefined : (schema.title || label);
  const fieldDescription = typeof options.description === "string" ? options.description : schema.description;
  const isFieldDisabled = disabled === true || readonly === true;

  const hasHeader = fieldLabel !== undefined || fieldDescription !== undefined;

  return (
    <Stack gap={4}>
      <Group align="center" gap="md" wrap="nowrap">
        {hasHeader === true && (
          <Stack gap={2} flex="0 1 42%" miw={0}>
            {fieldLabel !== undefined && (
              <Input.Label htmlFor={id} required={required}>
                {fieldLabel}
              </Input.Label>
            )}
            {fieldDescription !== undefined && (
              <Input.Description>
                {fieldDescription}
              </Input.Description>
            )}
          </Stack>
        )}
        <Group align="center" gap="sm" flex={1} miw={0} mb={customMarks !== undefined ? "md" : undefined} wrap="nowrap">
          <Slider
            id={`${id}-slider`}
            flex={1}
            disabled={isFieldDisabled}
            autoFocus={autofocus}
            value={sliderCurrentValue}
            onChange={handleSliderChange}
            onChangeEnd={handleSliderChangeEnd}
            min={minimumValue}
            max={maximumValue}
            step={stepValue}
            marks={customMarks}
            label={formatSliderLabel}
          />
          <NumberInput
            id={id}
            size="xs"
            disabled={isFieldDisabled}
            readOnly={readonly}
            value={numericCurrentValue ?? ""}
            onChange={handleNumberInputChange}
            onBlur={focusHandlers.onBlur}
            onFocus={focusHandlers.onFocus}
            min={minimumValue}
            max={maximumValue}
            step={stepValue}
            decimalScale={decimalScale}
            allowDecimal={isInteger === false}
            clampBehavior="blur"
            hideControls={false}
            w={88}
            styles={VALUE_INPUT_STYLES}
          />
        </Group>
      </Group>
      {errorMessage !== undefined && (
        <Input.Error>
          {errorMessage}
        </Input.Error>
      )}
    </Stack>
  );
}
