import { type ReactElement } from "react";
import { type WidgetProps } from "@rjsf/utils";

import RepositorySelect from "../../RepositorySelect/RepositorySelect.tsx";
import { createWidgetFocusHandlers, formatWidgetError } from "./widgetUtils.ts";


export default function RepositoryWidget({
  id,
  value,
  required,
  disabled,
  readonly,
  onChange,
  onBlur,
  onFocus,
  schema,
  rawErrors,
  hideError
}: WidgetProps): ReactElement
{
  return (
    <RepositorySelect
      id={id}
      label={schema.title}
      description={schema.description}
      error={formatWidgetError(rawErrors, hideError)}
      required={required}
      disabled={disabled || readonly}
      value={typeof value === "string" && value.length > 0 ? value : null}
      onChange={updatedValue => onChange(updatedValue === null ? undefined : updatedValue)}
      {...createWidgetFocusHandlers(id, value, onFocus, onBlur)}
    />
  );
}
