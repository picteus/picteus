import { useCallback, useMemo } from "react";
import {
  enumOptionsAutofocusIndex,
  enumOptionsDomValues,
  enumOptionSelectedValue,
  enumOptionsIsDisabled,
  enumOptionValueDecoder,
  getOptionValueFormat,
  type WidgetProps
} from "@rjsf/utils";

import { formatWidgetError } from "./widgetUtils.ts";


type SingleChoiceEnumOptionItemType = {
  readonly label: string;
  readonly encodedValue: string;
  readonly isDisabled: boolean;
  readonly isAutofocus: boolean;
};

type SingleChoiceEnumWidgetInputType = Pick<
  WidgetProps,
  "value" | "disabled" | "readonly" | "autofocus" | "label" | "hideLabel" | "schema" | "options" | "rawErrors" | "hideError" | "onChange"
>;

type SingleChoiceEnumWidgetStateType = {
  readonly fieldLabel: string | undefined;
  readonly fieldDescription: string | undefined;
  readonly errorMessage: string | undefined;
  readonly isFieldDisabled: boolean;
  readonly selectedEncodedValue: string | undefined;
  readonly items: readonly SingleChoiceEnumOptionItemType[];
  readonly handleChange: (updatedEncodedValue: string) => void;
};

// Resolves shared label, description, disabled state, encoded enum options, and change handler for single-choice widgets
export default function useSingleChoiceEnumWidget({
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
}: SingleChoiceEnumWidgetInputType): SingleChoiceEnumWidgetStateType
{
  const { enumOptions, enumDisabled, emptyValue } = options;
  const optionValueFormat = getOptionValueFormat(options);
  const isFieldDisabled = disabled === true || readonly === true;
  const selectedEncodedValue = enumOptionSelectedValue(value, enumOptions, false, optionValueFormat);

  const items = useMemo<readonly SingleChoiceEnumOptionItemType[]>(() =>
  {
    if (Array.isArray(enumOptions) === false)
    {
      return [];
    }
    const encodedValues = enumOptionsDomValues(enumOptions, optionValueFormat);
    const autofocusIndex = enumOptionsAutofocusIndex(enumOptions, enumDisabled, autofocus, value);
    return enumOptions.map((option, index) => ({
      label: option.label,
      encodedValue: encodedValues[index],
      isDisabled: isFieldDisabled === true || enumOptionsIsDisabled(option.value, enumDisabled) === true,
      isAutofocus: index === autofocusIndex
    }));
  }, [ enumOptions, enumDisabled, optionValueFormat, autofocus, value, isFieldDisabled ]);

  const handleChange = useCallback(
    (updatedEncodedValue: string): void =>
    {
      if (isFieldDisabled === false)
      {
        onChange(enumOptionValueDecoder(updatedEncodedValue, enumOptions, optionValueFormat, emptyValue));
      }
    },
    [ isFieldDisabled, onChange, enumOptions, optionValueFormat, emptyValue ]
  );

  return {
    fieldLabel: hideLabel === true ? undefined : (schema.title || label),
    fieldDescription: typeof options.description === "string" ? options.description : schema.description,
    errorMessage: formatWidgetError(rawErrors, hideError),
    isFieldDisabled,
    selectedEncodedValue,
    items,
    handleChange
  };
}
