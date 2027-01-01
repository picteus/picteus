import { type WidgetProps } from "@rjsf/utils";


type WidgetFocusHandlersType = {
  readonly onBlur?: () => void;
  readonly onFocus?: () => void;
};

// Formats RJSF field validation errors into a single string for Mantine input components
export function formatWidgetError(rawErrors: readonly string[] | undefined, hideError: boolean | undefined): string | undefined
{
  if (hideError === true || rawErrors === undefined || rawErrors.length === 0)
  {
    return undefined;
  }
  return rawErrors.join(", ");
}

// Builds optional focus and blur callbacks forwarding the widget id and current value to RJSF
export function createWidgetFocusHandlers(
  id: string,
  value: unknown,
  onFocus: WidgetProps["onFocus"],
  onBlur: WidgetProps["onBlur"]
): WidgetFocusHandlersType
{
  return {
    onBlur: id.length > 0 && onBlur !== undefined ? (): void => onBlur(id, value) : undefined,
    onFocus: id.length > 0 && onFocus !== undefined ? (): void => onFocus(id, value) : undefined
  };
}
