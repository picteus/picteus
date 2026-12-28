import "../generation/index.tsp";
import "./decorators.tsp";
import "./modifiers.tsp";

namespace Picteus.ViewKit;

@summary("Polymorphic root model for visual UI elements.")
@doc("Every concrete visual element carries a type discriminator whose literal value selects its model and renderer. The @discriminator(\"type\") metadata lets schema emitters and SDK generators represent derived models as a polymorphic hierarchy. Consumers should dispatch on the discriminator and preserve unknown elements when round-tripping data where possible.")
@discriminator("type")
model UiElement {
  @summary("Discriminator property identifying the concrete visual component")
  @doc("Concrete element tag. Derived models narrow this string to a literal such as string, table, or image-ref; it is used for polymorphic decoding and renderer selection.")
  type: string;
}

@summary("Reusable mixin adding an optional semantic generation parameter role to recipe-bearing ViewKit elements.")
@doc("Spread onto UiElement models that can represent a generation instruction parameter in recipe presentations.")
@dslIgnore
model WithGenerationRole {
  @summary("Optional semantic generation parameter role.")
  @doc("Identifies which canonical image generation parameter this element represents in a recipe presentation.")
  @semanticRole
  role?: Picteus.Generation.GenerationParameterRole;
}

@summary("Reusable mixin for scalar primitives supporting plain or badge representation.")
@doc("Spread onto UiElement models for compact scalar primitives (booleans, aspect ratios, dimensions, unbounded numbers) that can render either as ordinary inline text or as a read-only badge pill.")
@dslIgnore
model RepresentableElement {
  @summary("Display representation mode")
  @doc("Selects ordinary inline text or a badge pill. Defaults to plain when omitted.")
  representation?: Representation = Representation.plain;
}

@summary("Reusable mixin for block-level code and markup elements.")
@doc("Spread onto UiElement models for custom-rendered block elements carrying a raw text or markup payload and optional copy affordance.")
@dslIgnore
model ContentBlockElement {
  @summary("Raw block text or markup value")
  @doc("Source text or markup consumed by the client renderer. The schema treats it as an opaque string and does not validate syntax.")
  value: string;

  @summary("Optional visual modifiers (copyable)")
  @uiModifiers
  modifiers?: BaseModifiers;
}

@summary("Polymorphic base model for interactive actions.")
@doc("Shared action contract for user-invokable card controls. Concrete action models provide their own discriminator and action-specific destination or command fields.")
@discriminator("type")
model UiAction {
  @summary("Discriminator property")
  @doc("Concrete action tag used by clients to select the action behavior.")
  type: string;

  @summary("Display label for the action")
  @doc("User-facing label shown on the control. Keep it short and action-oriented.")
  label: string;
}
