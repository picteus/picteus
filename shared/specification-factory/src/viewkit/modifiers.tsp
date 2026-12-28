namespace Picteus.ViewKit;

@summary("Typographic stroke weight styling.")
enum TextWeight {
  @summary("Thin / light text weight")
  thin: "thin",

  @summary("Standard text weight")
  normal: "normal",

  @summary("Heavy / bold text weight")
  heavy: "heavy"
}

@summary("Visual text color intensity and contrast.")
enum TextIntensity {
  @summary("Low visual contrast / subdued text color")
  low: "low",

  @summary("Standard text color")
  medium: "medium",

  @summary("High visual contrast / intense text color")
  high: "high"
}

@summary("Display representation mode for scalar values.")
enum Representation {
  @summary("Standard inline text rendering")
  plain: "plain",

  @summary("Visual badge pill representation")
  badge: "badge"
}

@summary("Semantic color tone for badges and status elements.")
enum Tone {
  @summary("Neutral gray tone")
  neutral: "neutral",

  @summary("Success green tone")
  success: "success",

  @summary("Warning yellow/orange tone")
  warning: "warning",

  @summary("Danger red tone")
  danger: "danger"
}

@summary("Visual separator rendered between sequential elements or items.")
enum Separator {
  @summary("Vertical dividing bar")
  bar: "bar",

  @summary("Comma separator")
  comma: "comma",

  @summary("Bullet dot separator")
  dot: "dot",

  @summary("Forward slash separator")
  slash: "slash",

  @summary("Dash separator")
  dash: "dash",

  @summary("Space separator")
  space: "space"
}

@summary("Geometric shape representation for visual containers and indicators.")
enum Shape {
  @summary("Circular container shape")
  circle: "circle",

  @summary("Square container shape")
  square: "square"
}

@summary("Relative sizing scale for visual elements and indicators.")
enum Size {
  @summary("Compact small size")
  small: "small",

  @summary("Standard medium size")
  medium: "medium",

  @summary("Prominent large size")
  large: "large"
}

@summary("Measurement unit for text truncation.")
enum TruncateMode {
  @summary("Truncate by total character count")
  characters: "characters",

  @summary("Truncate by number of rendered lines")
  lines: "lines"
}

@summary("Position where ellipsis is placed when truncating text.")
enum TruncatePosition {
  @summary("Truncate at the start of the text (e.g. \"…/outputs/ComfyUI\")")
  start: "start",

  @summary("Truncate in the middle of the text (e.g. \"3f9c2e1a…7b07d\")")
  middle: "middle",

  @summary("Truncate at the end of the text")
  end: "end"
}

@summary("Truncation configuration for long textual content with optional expand affordance.")
@doc("Controls how a renderer abbreviates long text. When mode is characters, limit represents maximum character count and position controls where the ellipsis is placed; when mode is lines, limit represents visual line count.")
model TruncateOptions {
  @summary("Maximum threshold limit before truncating")
  @doc("Threshold after which the renderer can shorten the displayed text. When mode is characters, this represents character count; when mode is lines, this represents visual line count.")
  limit: int32;

  @summary("Truncation measurement mode (characters or lines)")
  @doc("Whether limit represents character count or line count. Defaults to lines.")
  mode?: TruncateMode = TruncateMode.lines;

  @summary("Position of the ellipsis when truncating by characters")
  @doc("Selects start, middle, or end truncation for character-based truncation. Defaults to end.")
  position?: TruncatePosition = TruncatePosition.end;

  @summary("Whether to render a \"Show more\" / \"Show less\" toggle affordance")
  @doc("When true, permits an expand/collapse control for text beyond the truncation threshold. Defaults to true.")
  showMore?: boolean = true;
}

@summary("Base modifier traits for elements that support copy affordance.")
@doc("Common optional presentation traits shared by primitive values and content renderers. Modifiers affect how content is displayed or copied; they do not transform the source value.")
model BaseModifiers {
  @summary("Adds an interactive copy button/action next to the rendered value")
  @doc("When true, exposes a copy affordance for the associated value where supported by the renderer.")
  copyable?: boolean;
}

@summary("Common modifier traits that can be attached to primitive elements.")
@doc("Extends BaseModifiers with text styling controls. Defaults provide normal weight, medium intensity, and proportional text unless a feature explicitly overrides them.")
model PrimitiveModifiers extends BaseModifiers {
  @summary("Configures truncation threshold with show-more affordance")
  @doc("Optional text abbreviation behavior. The source text remains unchanged, and the renderer may offer expansion according to showMore.")
  truncate?: TruncateOptions;

  @summary("Typographic text weight")
  @doc("Relative font weight for textual rendering; defaults to normal.")
  weight?: TextWeight = TextWeight.normal;

  @summary("Visual text color intensity")
  @doc("Relative contrast treatment for the text; defaults to medium.")
  intensity?: TextIntensity = TextIntensity.medium;

  @summary("Whether to use monospace font rendering (for hashes, IDs, codes)")
  @doc("When true, requests a fixed-width font suitable for identifiers and code-like values. Defaults to false.")
  monospace?: boolean = false;
}
