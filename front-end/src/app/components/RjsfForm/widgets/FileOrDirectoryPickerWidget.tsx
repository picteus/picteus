import { type ChangeEvent, type ReactElement } from "react";
import { ActionIcon, TextInput } from "@mantine/core";
import { IconFileSearch, IconFolderSearch } from "@tabler/icons-react";
import { type WidgetProps } from "@rjsf/utils";
import { useTranslation } from "react-i18next";

import { useFileOrDirectoryPicker } from "app/hooks";

import Common from "../../Common/Common.ts";
import { createWidgetFocusHandlers, formatWidgetError } from "./widgetUtils.ts";


type FileOrDirectoryPickerWidgetPropsType = WidgetProps & {
  readonly kind: "file" | "directory";
};

export default function FileOrDirectoryPickerWidget({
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
  placeholder,
  options,
  rawErrors,
  hideError,
  kind
}: FileOrDirectoryPickerWidgetPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const pickFileOrDirectory = useFileOrDirectoryPicker();

  async function handleOnClickBrowse(): Promise<void>
  {
    const currentPath = typeof value === "string" && value.trim() !== "" ? value : "";
    const selectedPath = await pickFileOrDirectory(kind, "open", currentPath);
    if (selectedPath !== undefined)
    {
      onChange(selectedPath);
    }
  }

  const canBrowse = !disabled && !readonly;

  return (
    <TextInput
      id={id}
      label={hideLabel ? undefined : (schema.title || label)}
      description={schema.description}
      error={formatWidgetError(rawErrors, hideError)}
      required={required}
      disabled={disabled || readonly}
      readOnly={readonly}
      value={typeof value === "string" ? value : ""}
      placeholder={placeholder || t(`widgets.${kind}PlaceHolder`)}
      onChange={(event: ChangeEvent<HTMLInputElement>): void =>
      {
        const updatedValue = event.currentTarget.value;
        onChange(updatedValue === "" ? options.emptyValue : updatedValue);
      }}
      {...createWidgetFocusHandlers(id, value, onFocus, onBlur)}
      rightSection={
        canBrowse ? (
          <ActionIcon
            onClick={(): void =>
            {
              void handleOnClickBrowse();
            }}
            variant="default"
            size="lg"
            title={t(`useFileOrDirectoryPicker.${kind}`)}
          >
            {kind === "file" ? <IconFileSearch stroke={Common.IconStrokeSize}/> : <IconFolderSearch stroke={Common.IconStrokeSize}/>}
          </ActionIcon>
        ) : undefined
      }
    />
  );
}
