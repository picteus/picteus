import { ReactElement, useMemo } from "react";
import { WidgetProps } from "@rjsf/utils";

import ImagePickerField from "../../ImagePickerField/ImagePickerField.tsx";
import { createWidgetFocusHandlers, formatWidgetError } from "./widgetUtils.ts";


export default function ImagePickerWidget({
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
  rawErrors,
  hideError
}: WidgetProps): ReactElement
{
  const isMultiple = schema.type === "array" || Array.isArray(value);
  const minimumCount = isMultiple === true
    ? (typeof schema.minItems === "number" ? schema.minItems : (required === true ? 1 : 0))
    : (required === true ? 1 : 0);
  const maximumCount = isMultiple === true
    ? (typeof schema.maxItems === "number" ? schema.maxItems : undefined)
    : 1;

  const selectedIds = useMemo<string[]>(() =>
  {
    if (isMultiple === false)
    {
      return typeof value === "string" && value.length > 0 ? [ value ] : [];
    }
    if (Array.isArray(value))
    {
      return value.filter((item): item is string => typeof item === "string" && item.length > 0);
    }
    return [];
  }, [ isMultiple, value ]);

  function handleChange(nextIds: string[]): void
  {
    if (isMultiple === false)
    {
      onChange(nextIds.length > 0 ? nextIds[0] : undefined);
      return;
    }
    onChange(nextIds.length > 0 ? nextIds : undefined);
  }

  return (
    <ImagePickerField
      id={id}
      label={hideLabel === true ? undefined : (schema.title || label)}
      description={schema.description}
      error={formatWidgetError(rawErrors, hideError)}
      required={required}
      disabled={disabled === true || readonly === true}
      constraints={{ countRange: { minimum: minimumCount, maximum: maximumCount } }}
      value={selectedIds}
      onChange={handleChange}
      {...createWidgetFocusHandlers(id, value, onFocus, onBlur)}
    />
  );
}
