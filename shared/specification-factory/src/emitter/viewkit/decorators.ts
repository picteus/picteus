import { DecoratorContext, Model, ModelProperty, Program } from "@typespec/compiler";

import { PICTEUS_NAMESPACE } from "../common.js";


export const namespace = `${PICTEUS_NAMESPACE}.ViewKit`;

export type DslAliasName =
  | "multiSlot"
  | "labelValue"
  | "flowing"
  | "surface"
  | "color"
  | "numberStars"
  | "numberMeter"
  | "imageRef"
  | "code"
  | "markdown"
  | "html";

export type UiLayoutKind =
  | "card"
  | "row"
  | "row-slots"
  | "flowing"
  | "surface"
  | "table"
  | "repeating-group"
  | "accordion";

export type UiWidgetKind =
  | "string"
  | "strings"
  | "string-url"
  | "ratio"
  | "dimensions"
  | "color"
  | "number-unbounded"
  | "number-stars"
  | "meter"
  | "boolean"
  | "timestamp"
  | "image-ref"
  | "divider"
  | "code"
  | "markdown"
  | "html"
  | "button-action"
  | "link-action";

export type UiDividerOrientation = "horizontal" | "vertical";

export interface UiDividerOptions
{

  readonly orientation?: UiDividerOrientation;

}

export type UiMeterBoundKind = "minimum" | "maximum" | "label" | "unit";

const dslRoots = new WeakSet<Model>();
const modelAliases = new WeakMap<Model, DslAliasName[]>();
const dslIgnoredModels = new WeakSet<Model>();

const uiLayouts = new WeakMap<Model, UiLayoutKind>();
const uiWidgets = new WeakMap<Model, UiWidgetKind>();
const uiLabels = new WeakSet<ModelProperty>();
const uiValues = new WeakSet<ModelProperty>();
const uiDividers = new WeakMap<ModelProperty, UiDividerOptions>();
const uiMeterBounds = new WeakMap<ModelProperty, UiMeterBoundKind>();
const uiModifiersProps = new WeakSet<ModelProperty>();
const semanticRoleProps = new WeakSet<ModelProperty>();
const customRendererModels = new WeakSet<Model>();

export function $dslRoot(_context: DecoratorContext, target: Model): void
{
  dslRoots.add(target);
}

export function $dslAlias(_context: DecoratorContext, target: Model, name: DslAliasName): void
{
  const list = modelAliases.get(target) ?? [];
  list.push(name);
  modelAliases.set(target, list);
}

export function $dslIgnore(_context: DecoratorContext, target: Model): void
{
  dslIgnoredModels.add(target);
}

export function $uiLayout(_context: DecoratorContext, target: Model, layout: UiLayoutKind): void
{
  uiLayouts.set(target, layout);
}

export function $uiWidget(_context: DecoratorContext, target: Model, widget: UiWidgetKind): void
{
  uiWidgets.set(target, widget);
}

export function $uiLabel(_context: DecoratorContext, target: ModelProperty): void
{
  uiLabels.add(target);
}

export function $uiValue(_context: DecoratorContext, target: ModelProperty): void
{
  uiValues.add(target);
}

export function $uiDivider(_context: DecoratorContext, target: ModelProperty, orientation?: UiDividerOrientation): void
{
  uiDividers.set(target, { orientation: orientation ?? "horizontal" });
}

export function $uiMeterBound(_context: DecoratorContext, target: ModelProperty, bound: UiMeterBoundKind): void
{
  uiMeterBounds.set(target, bound);
}

export function $uiModifiers(_context: DecoratorContext, target: ModelProperty): void
{
  uiModifiersProps.add(target);
}

export function $semanticRole(_context: DecoratorContext, target: ModelProperty): void
{
  semanticRoleProps.add(target);
}

export function $customRenderer(_context: DecoratorContext, target: Model): void
{
  customRendererModels.add(target);
}

export function isDslRoot(_program: Program, target: Model): boolean
{
  return dslRoots.has(target);
}

export function getModelAliases(_program: Program, target: Model): DslAliasName[]
{
  return modelAliases.get(target) ?? [];
}

export function isDslIgnored(_program: Program, target: Model): boolean
{
  return dslIgnoredModels.has(target);
}

export function getUiLayout(_program: Program, target: Model): UiLayoutKind | undefined
{
  return uiLayouts.get(target);
}

export function getUiWidget(_program: Program, target: Model): UiWidgetKind | undefined
{
  return uiWidgets.get(target);
}

export function isUiLabel(_program: Program, target: ModelProperty): boolean
{
  return uiLabels.has(target);
}

export function isUiValue(_program: Program, target: ModelProperty): boolean
{
  return uiValues.has(target);
}

export function getUiDivider(_program: Program, target: ModelProperty): UiDividerOptions | undefined
{
  return uiDividers.get(target);
}

export function isUiDivider(_program: Program, target: ModelProperty): boolean
{
  return uiDividers.has(target);
}

export function getUiMeterBound(_program: Program, target: ModelProperty): UiMeterBoundKind | undefined
{
  return uiMeterBounds.get(target);
}

export function isUiModifiers(_program: Program, target: ModelProperty): boolean
{
  return uiModifiersProps.has(target);
}

export function isSemanticRole(_program: Program, target: ModelProperty): boolean
{
  return semanticRoleProps.has(target);
}

export function isCustomRenderer(_program: Program, target: Model): boolean
{
  return customRendererModels.has(target);
}
