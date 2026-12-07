import { type RefObject, useEffect, useRef } from "react";


const INTERACTIVE_TARGET_SELECTOR = "[role='slider'], [role='separator'], [role='combobox'], [role='listbox'], [role='menu'], [role='menubar'], [role='tablist'], [role='tab']";

function isElementVisible(element: HTMLElement): boolean
{
  return (
    element.isConnected === true &&
    element.getClientRects().length > 0 &&
    window.getComputedStyle(element).visibility === "visible" &&
    element.closest("[inert]") === null
  );
}

function isWithinActiveScope(scopeElement: HTMLElement | null): boolean
{
  if (scopeElement === null || isElementVisible(scopeElement) === false)
  {
    return false;
  }

  const activeModals = Array.from(document.querySelectorAll<HTMLElement>("[aria-modal='true']")).filter(isElementVisible);
  return !(activeModals.length > 0 && activeModals[activeModals.length - 1].contains(scopeElement) === false);
}

function isInteractiveTarget(target: EventTarget | null): boolean
{
  if (!(target instanceof HTMLElement))
  {
    return false;
  }

  if (
    target.isContentEditable === true ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  )
  {
    return true;
  }

  return target.closest(INTERACTIVE_TARGET_SELECTOR) !== null;
}

type UseKeyOptionsType = {
  modifier?: "metaOrCtrl" | "none";
  withShift?: boolean;
  isEnabled?: boolean;
  shouldIgnoreRepeat?: boolean;
  scopeRef?: RefObject<HTMLElement | null>;
  shouldIgnoreInteractiveTargets?: boolean;
};

export default function useKey(key: string, callback: () => void, options?: UseKeyOptionsType): void
{
  const callbackRef = useRef<() => void>(callback);
  const optionsRef = useRef<UseKeyOptionsType | undefined>(options);

  callbackRef.current = callback;
  optionsRef.current = options;

  useEffect(() =>
  {
    const mountTime = performance.now();

    function handleKeyDown(event: KeyboardEvent): void
    {
      const currentOptions = optionsRef.current;

      // We ignore events that originated prior to or at the moment the hook mounted.
      if (
        event.defaultPrevented === true ||
        event.timeStamp <= mountTime ||
        event.key.toLowerCase() !== key.toLowerCase() ||
        currentOptions?.isEnabled === false ||
        (currentOptions?.shouldIgnoreRepeat === true && event.repeat === true) ||
        (currentOptions?.modifier === "none" && (event.altKey === true || event.ctrlKey === true || event.metaKey === true || event.shiftKey === true)) ||
        (currentOptions?.modifier === "metaOrCtrl" && (!(event.metaKey || event.ctrlKey) || event.altKey === true || event.shiftKey !== (currentOptions?.withShift === true)))
      )
      {
        return;
      }

      if (currentOptions?.scopeRef !== undefined && isWithinActiveScope(currentOptions.scopeRef.current) === false)
      {
        return;
      }

      if (currentOptions?.shouldIgnoreInteractiveTargets === true && isInteractiveTarget(event.target) === true)
      {
        return;
      }

      event.preventDefault();
      callbackRef.current();
    }

    document.addEventListener("keydown", handleKeyDown);
    return (): void =>
    {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [ key ]);
}
