import { type ReactElement } from "react";
import { type WidgetProps } from "@rjsf/utils";

import CollectionSelect from "../../CollectionSelect/CollectionSelect.tsx";


export default function CollectionWidget({
  id,
  value,
  required,
  disabled,
  readonly,
  onChange,
  onBlur,
  onFocus,
  schema
}: WidgetProps): ReactElement
{
  return (
    <CollectionSelect
      id={id}
      label={schema.title}
      description={schema.description}
      required={required}
      disabled={disabled || readonly}
      value={value !== undefined && value !== null ? value.toString() : null}
      onChange={updatedValue =>
      {
        if (updatedValue === null)
        {
          onChange(undefined);
        }
        else
        {
          onChange(schema.type === "integer" || schema.type === "number" ? Number(updatedValue) : updatedValue);
        }
      }}
      onBlur={id && onBlur ? () => onBlur(id, value) : undefined}
      onFocus={id && onFocus ? () => onFocus(id, value) : undefined}
    />
  );
}
