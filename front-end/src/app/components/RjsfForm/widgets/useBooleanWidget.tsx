import { type ChangeEvent, type FocusEvent, type ReactNode, useCallback } from "react";
import { Text } from "@mantine/core";
import { getCheckboxRequired, widgetDrawsLabelText, type WidgetProps } from "@rjsf/utils";

import { formatWidgetError } from "./widgetUtils.ts";


type BooleanWidgetControlPropsType = {
  readonly id: string;
  readonly name: string;
  readonly label: ReactNode;
  readonly description: string | undefined;
  readonly disabled: boolean;
  readonly required: boolean;
  readonly autoFocus: boolean | undefined;
  readonly checked: boolean;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onBlur: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onFocus: (event: FocusEvent<HTMLInputElement>) => void;
  readonly error: string | undefined;
};

// Resolves shared Mantine Checkbox and Switch control props for RJSF boolean widgets
export default function useBooleanWidget(props: WidgetProps): BooleanWidgetControlPropsType
{
  const {
    id,
    htmlName,
    value = false,
    disabled,
    readonly,
    autofocus,
    label,
    schema,
    options,
    rawErrors,
    hideError,
    onChange,
    onBlur,
    onFocus
  } = props;

  const isLabelHidden = widgetDrawsLabelText(props) === false;
  const { trueValueRequired, marksRequired } = getCheckboxRequired(props);
  const rawDescription = typeof options.description === "string" ? options.description : schema.description;
  const description = isLabelHidden === true ? undefined : rawDescription;

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void =>
    {
      if (disabled !== true && readonly !== true)
      {
        onChange(event.currentTarget.checked);
      }
    },
    [ onChange, disabled, readonly ]
  );

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLInputElement>): void =>
    {
      onBlur(id, event.currentTarget.checked);
    },
    [ onBlur, id ]
  );

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLInputElement>): void =>
    {
      onFocus(id, event.currentTarget.checked);
    },
    [ onFocus, id ]
  );

  const resolvedLabel = isLabelHidden === false ? (
    marksRequired === true ? (
      <>
        {label}
        <Text component="span" size="sm" c="red"> *</Text>
      </>
    ) : label
  ) : undefined;

  return {
    id,
    name: htmlName || id,
    label: resolvedLabel,
    description,
    disabled: disabled === true || readonly === true,
    required: trueValueRequired,
    autoFocus: autofocus,
    checked: Boolean(value),
    onChange: handleChange,
    onBlur: handleBlur,
    onFocus: handleFocus,
    error: formatWidgetError(rawErrors, hideError)
  };
}
