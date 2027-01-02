import { type ChangeEvent, type ReactElement } from "react";
import { Group, Progress, Stack, Text, Textarea } from "@mantine/core";
import { type WidgetProps } from "@rjsf/utils";
import { useTranslation } from "react-i18next";

import { createWidgetFocusHandlers, formatWidgetError } from "./widgetUtils.ts";


const WARNING_THRESHOLD_RATIO = 0.9;
const TABULAR_NUMBERS_STYLE = { fontVariantNumeric: "tabular-nums" } as const;

export default function PromptWidget({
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
  autofocus
}: WidgetProps): ReactElement
{
  const [ t ] = useTranslation();

  const textValue = typeof value === "string" ? value : "";
  const characterCount = Array.from(textValue).length;
  const minimumLength = typeof schema.minLength === "number" && schema.minLength > 0 ? schema.minLength : undefined;
  const maximumLength = typeof schema.maxLength === "number" && schema.maxLength > 0 ? schema.maxLength : undefined;
  const rows = typeof options.rows === "number" ? options.rows : undefined;

  const shouldShowMinimumConstraint =
    minimumLength !== undefined && !(minimumLength === 1 && required === true);
  const isOverMaximum = maximumLength !== undefined && characterCount > maximumLength;
  const isBelowMinimum = minimumLength !== undefined && characterCount < minimumLength;
  const isNearMaximum =
    maximumLength !== undefined
    && isOverMaximum === false
    && characterCount / maximumLength >= WARNING_THRESHOLD_RATIO;

  const errorMessage = formatWidgetError(rawErrors, hideError);
  const fieldLabel = hideLabel === true ? undefined : (schema.title || label);
  const fieldDescription = typeof options.description === "string" ? options.description : schema.description;
  const focusHandlers = createWidgetFocusHandlers(id, value, onFocus, onBlur);

  function handleTextChange(event: ChangeEvent<HTMLTextAreaElement>): void
  {
    const updatedValue = event.currentTarget.value;
    onChange(updatedValue === "" ? options.emptyValue : updatedValue);
  }

  const formattedCount = characterCount.toLocaleString();
  const statusSegments: string[] = [];

  if (shouldShowMinimumConstraint === true && minimumLength !== undefined)
  {
    const formattedMinimum = minimumLength.toLocaleString();
    if (isBelowMinimum === true)
    {
      statusSegments.push(
        t("widgets.prompt.minimumLengthNeeded", {
          formattedMinimum,
          formattedRemaining: (minimumLength - characterCount).toLocaleString()
        })
      );
    }
    else
    {
      statusSegments.push(t("widgets.prompt.minimumLength", { formattedMinimum }));
    }
  }

  if (maximumLength !== undefined)
  {
    if (isOverMaximum === true)
    {
      statusSegments.push(
        t("widgets.prompt.charactersOverLimit", {
          formattedCount: (characterCount - maximumLength).toLocaleString()
        })
      );
    }
    else
    {
      statusSegments.push(
        t("widgets.prompt.charactersLeft", {
          formattedCount: (maximumLength - characterCount).toLocaleString()
        })
      );
    }
  }

  const statusText = statusSegments.join(" · ");
  const hasMinimumWarning =
    shouldShowMinimumConstraint === true && isBelowMinimum === true && (characterCount > 0 || errorMessage !== undefined);
  const counterColor = isOverMaximum === true
    ? "red"
    : (isNearMaximum === true ? "orange" : "dimmed");
  const statusColor = hasMinimumWarning === true ? "red" : counterColor;
  const progressColor = isOverMaximum === true
    ? "red"
    : (isNearMaximum === true ? "orange" : "blue");
  const progressPercentage = maximumLength !== undefined
    ? Math.min(100, (characterCount / maximumLength) * 100)
    : 0;
  const textareaError = errorMessage ?? (isOverMaximum === true ? true : undefined);

  return (
    <Stack gap={4}>
      <Textarea
        id={id}
        label={fieldLabel}
        description={fieldDescription}
        placeholder={placeholder}
        required={required}
        disabled={disabled === true || readonly === true}
        readOnly={readonly}
        autoFocus={autofocus}
        rows={rows}
        value={textValue}
        error={textareaError}
        onChange={handleTextChange}
        onBlur={focusHandlers.onBlur}
        onFocus={focusHandlers.onFocus}
      />
      {maximumLength !== undefined && (
        <Progress
          size="xs"
          radius="xl"
          value={progressPercentage}
          color={progressColor}
        />
      )}
      <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
        {statusText.length > 0 && (
          <Text size="xs" c={statusColor} style={TABULAR_NUMBERS_STYLE}>
            {statusText}
          </Text>
        )}
        <Text size="xs" c={counterColor} ml="auto" style={TABULAR_NUMBERS_STYLE}>
          {maximumLength !== undefined
            ? t("widgets.prompt.typedOfMaximum", {
              formattedCount,
              formattedMaximum: maximumLength.toLocaleString()
            })
            : t("widgets.prompt.characterCount", {
              count: characterCount,
              formattedCount
            })}
        </Text>
      </Group>
    </Stack>
  );
}
