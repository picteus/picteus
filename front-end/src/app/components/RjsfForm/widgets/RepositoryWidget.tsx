import { type ReactElement } from "react";
import { type WidgetProps } from "@rjsf/utils";

import RepositorySelect from "../../RepositorySelect/RepositorySelect.tsx";


export default function RepositoryWidget(props: WidgetProps): ReactElement
{
  const { id, value, required, disabled, readonly, onChange, onBlur, onFocus, schema } = props;

  return (
    <RepositorySelect
      id={id}
      label={schema.title}
      description={schema.description}
      required={required}
      disabled={disabled || readonly}
      value={typeof value === "string" && value.length > 0 ? value : null}
      onChange={updatedValue => onChange(updatedValue === null ? undefined : updatedValue)}
      onBlur={id && onBlur ? () => onBlur(id, value) : undefined}
      onFocus={id && onFocus ? () => onFocus(id, value) : undefined}
      mb="md"
    />
  );
}
