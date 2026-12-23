import { type CSSProperties, useMemo, useState } from "react";
import { type PopoverProps } from "@mantine/core";


type FloatingMiddlewaresType = NonNullable<PopoverProps["middlewares"]>;

const FLOATING_BOUNDARY_ATTRIBUTE = "data-floating-boundary";
const FLOATING_DROPDOWN_VIEWPORT_MARGIN = 16;
const MINIMUM_BOUNDED_DROPDOWN_HEIGHT = 180;

export const FLOATING_DROPDOWN_MAX_HEIGHT = `calc(var(--floating-available-height, 75vh) - ${FLOATING_DROPDOWN_VIEWPORT_MARGIN}px)`;
export const MODAL_LIST_MAX_HEIGHT = "clamp(160px, 40dvh, 480px)";

export const COMBOBOX_OPTION_TRUNCATION_STYLES: { readonly option: CSSProperties } =
  {
    option: {
      minWidth: 0,
      overflow: "hidden"
    }
  };

export const SCROLL_AREA_BLOCK_CONTENT_STYLES: { readonly content: CSSProperties } =
  {
    content: {
      display: "block",
      minWidth: 0,
      width: "100%"
    }
  };

type UseFloatingHeightMiddlewaresResultType =
  {
    readonly targetRef: (node: HTMLElement | null) => void;
    readonly middlewares: FloatingMiddlewaresType;
  };

function computeRectAvailableHeight(
  referenceRect: DOMRect,
  topEdge: number,
  bottomEdge: number,
  placement: string,
  margin: number
): number
{
  if (placement.startsWith("bottom") === true)
  {
    return bottomEdge - referenceRect.bottom - margin;
  }
  if (placement.startsWith("top") === true)
  {
    return referenceRect.top - topEdge - margin;
  }
  return (bottomEdge - topEdge) - margin * 2;
}

function computeBoundaryAvailableHeight(
  reference: unknown,
  placement: string,
  margin: number
): number | undefined
{
  if (!(reference instanceof HTMLElement))
  {
    return undefined;
  }

  const boundaryElement = reference.closest<HTMLElement>(`[${FLOATING_BOUNDARY_ATTRIBUTE}]`);
  if (boundaryElement === null)
  {
    return undefined;
  }

  const boundaryRect = boundaryElement.getBoundingClientRect();
  return computeRectAvailableHeight(
    reference.getBoundingClientRect(),
    boundaryRect.top,
    boundaryRect.bottom,
    placement,
    margin
  );
}

function computeViewportAvailableHeight(
  reference: unknown,
  placement: string,
  margin: number
): number | undefined
{
  if (!(reference instanceof HTMLElement))
  {
    return undefined;
  }

  return computeRectAvailableHeight(
    reference.getBoundingClientRect(),
    0,
    window.innerHeight,
    placement,
    margin
  );
}

function createFloatingHeightMiddlewares(boundary?: HTMLElement): FloatingMiddlewaresType
{
  const margin = FLOATING_DROPDOWN_VIEWPORT_MARGIN;
  const resolvedBoundary = boundary ?? "clippingAncestors";

  return {
    flip: {
      boundary: resolvedBoundary,
      padding: margin,
      fallbackStrategy: "bestFit"
    },
    shift: {
      boundary: resolvedBoundary,
      padding: margin
    },
    size: {
      boundary: resolvedBoundary,
      padding: margin,
      apply({ availableHeight, elements, placement }): void
      {
        let resolvedMaxHeight = availableHeight;

        // We fall back to the viewport space when a compact boundary leaves too little room on either side
        if (boundary !== undefined && resolvedMaxHeight < MINIMUM_BOUNDED_DROPDOWN_HEIGHT)
        {
          const viewportHeight = computeViewportAvailableHeight(elements.reference, placement, margin);
          if (viewportHeight !== undefined)
          {
            resolvedMaxHeight = Math.max(resolvedMaxHeight, viewportHeight);
          }
        }

        // We also cap against an enclosing boundary when using the static default middleware without a target ref
        if (boundary === undefined)
        {
          const boundaryAvailableHeight = computeBoundaryAvailableHeight(elements.reference, placement, margin);
          if (boundaryAvailableHeight !== undefined && boundaryAvailableHeight >= MINIMUM_BOUNDED_DROPDOWN_HEIGHT)
          {
            resolvedMaxHeight = Math.min(resolvedMaxHeight, boundaryAvailableHeight);
          }
        }

        elements.floating.style.setProperty(
          "--floating-available-height",
          `${Math.max(0, Math.floor(resolvedMaxHeight))}px`
        );
      }
    }
  };
}

export function useFloatingHeightMiddlewares(): UseFloatingHeightMiddlewaresResultType
{
  const [ targetElement, setTargetElement ] = useState<HTMLElement | null>(null);

  const middlewares = useMemo<FloatingMiddlewaresType>(() =>
  {
    const boundary = targetElement?.closest<HTMLElement>(`[${FLOATING_BOUNDARY_ATTRIBUTE}]`) ?? undefined;
    return createFloatingHeightMiddlewares(boundary);
  }, [ targetElement ]);

  return useMemo<UseFloatingHeightMiddlewaresResultType>(
    () => ({ targetRef: setTargetElement, middlewares }),
    [ middlewares ]
  );
}

export const DEFAULT_FLOATING_HEIGHT_MIDDLEWARES: FloatingMiddlewaresType = createFloatingHeightMiddlewares();
