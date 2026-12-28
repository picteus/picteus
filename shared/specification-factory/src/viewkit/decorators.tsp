import "../../dist/emitter/viewkit/decorators.js";

using TypeSpec.Reflection;

namespace Picteus.ViewKit;

/** Marks a model as the root composition container for fluent builder generation. */
extern dec dslRoot(target: Model);

/** Declares an ergonomic DSL function alias for this model. */
extern dec dslAlias(
  target: Model,
  name: valueof (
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
    | "html"
  )
);

/** Excludes a model from public DSL factory generation (e.g. internal specimen fixtures). */
extern dec dslIgnore(target: Model);

/** Declares the container layout strategy for a UI element model. */
extern dec uiLayout(
  target: Model,
  layout: valueof (
    | "card"
    | "row"
    | "row-slots"
    | "flowing"
    | "surface"
    | "table"
    | "repeating-group"
    | "accordion"
  )
);

/** Declares the visual widget role for a primitive or leaf element. */
extern dec uiWidget(
  target: Model,
  widget: valueof (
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
    | "link-action"
  )
);

/** Marks a property as the muted descriptive key/label in a row/card layout. */
extern dec uiLabel(target: ModelProperty);

/** Marks a property as the primary nested value container (rendered via polymorphic dispatcher). */
extern dec uiValue(target: ModelProperty);

/** Marks a boolean property as a toggleable separator/divider. */
extern dec uiDivider(
  target: ModelProperty,
  orientation?: valueof ("horizontal" | "vertical")
);

/** Marks a property as a numeric scale bound or unit for meters/ratings. */
extern dec uiMeterBound(
  target: ModelProperty,
  bound: valueof ("minimum" | "maximum" | "label" | "unit")
);

/** Marks a property as carrying common primitive modifiers (copyable, truncate, emphasis, monospace). */
extern dec uiModifiers(target: ModelProperty);

/** Marks a property as carrying the optional semantic generation parameter role. */
extern dec semanticRole(target: ModelProperty);

/** Marks an element model as having delegated rendering in host applications. */
extern dec customRenderer(target: Model);
