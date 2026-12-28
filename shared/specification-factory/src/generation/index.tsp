import "../../dist/emitter/generation/decorators.js";

using TypeSpec.Reflection;

@summary("Canonical semantic roles for image generation parameters.")
@doc("Defines the shared GenerationParameterRole enum and its JSON Schema type and value constraints used by both AI model parameter schemas and ViewKit recipe presentations.")
namespace Picteus.Generation;

@summary("Declares the single allowed JSON Schema type for a GenerationParameterRole member.")
extern dec supportedJsonSchemaType(
  target: EnumMember,
  schemaType: valueof ("string" | "integer" | "number" | "boolean")
);

@summary("Declares the inclusive minimum numeric value allowed for a GenerationParameterRole member.")
extern dec roleMinimum(target: EnumMember, value: valueof numeric);

@summary("Declares the exclusive minimum numeric value allowed for a GenerationParameterRole member.")
extern dec roleExclusiveMinimum(target: EnumMember, value: valueof numeric);

@summary("Declares the required regular expression pattern for string values of a GenerationParameterRole member.")
extern dec rolePattern(target: EnumMember, pattern: valueof string);

@summary("Canonical semantic roles for properties participating in image generation instructions.")
@doc("Identifies the meaning of a generation parameter in AiModelImageGenerationSpecification.parameters (via semantics.role) and in ViewKit recipe elements (via role). Every role maps to a single JSON Schema type and optional universal value constraints.")
enum GenerationParameterRole {
  @summary("Primary or secondary textual prompt instruction.")
  @supportedJsonSchemaType("string")
  Prompt: "prompt",

  @summary("Text describing elements or traits to exclude from the generated image.")
  @supportedJsonSchemaType("string")
  NegativePrompt: "negativePrompt",

  @summary("Whether the provider rewrites or expands the prompt before generation.")
  @supportedJsonSchemaType("boolean")
  PromptEnhancement: "promptEnhancement",

  @summary("Target width-to-height proportion (for example \"16:9\", \"1:1\"), independent of pixel count.")
  @doc("Recommended canonical format is \"W:H\" or \"auto\", though provider-specific named presets are also permitted.")
  @supportedJsonSchemaType("string")
  AspectRatio: "aspectRatio",

  @summary("Single combined width-by-height preset fixing both size and aspect ratio together (for example \"1024x1024\", \"1536x1024\", \"auto\").")
  @supportedJsonSchemaType("string")
  @rolePattern("^(auto|[1-9]\\d*x[1-9]\\d*)$")
  Dimensions: "dimensions",

  @summary("Explicit output image width in pixels (paired with Height).")
  @supportedJsonSchemaType("integer")
  @roleMinimum(1)
  Width: "width",

  @summary("Explicit output image height in pixels (paired with Width).")
  @supportedJsonSchemaType("integer")
  @roleMinimum(1)
  Height: "height",

  @summary("Output pixel-area or density tier independent of aspect ratio (for example \"1k\", \"2k\", \"4k\", \"auto\").")
  @supportedJsonSchemaType("string")
  Resolution: "resolution",

  @summary("Generation fidelity versus speed or cost tier (for example \"low\", \"medium\", \"high\", \"quality\", \"fast\").")
  @supportedJsonSchemaType("string")
  Quality: "quality",

  @summary("Deterministic random number generator seed for reproducible outputs.")
  @supportedJsonSchemaType("integer")
  Seed: "seed",

  @summary("Number of iterative denoising or sampling steps.")
  @supportedJsonSchemaType("integer")
  @roleMinimum(1)
  InferenceSteps: "inferenceSteps",

  @summary("Strength of adherence to the prompt (classifier-free guidance / CFG scale).")
  @supportedJsonSchemaType("number")
  @roleMinimum(0)
  GuidanceScale: "guidanceScale",

  @summary("Transformation or denoising intensity when editing or transforming an input image.")
  @supportedJsonSchemaType("number")
  @roleMinimum(0)
  Strength: "strength",

  @summary("Sampling algorithm used during image synthesis.")
  @supportedJsonSchemaType("string")
  Sampler: "sampler",

  @summary("Noise schedule controlling step progression during synthesis.")
  @supportedJsonSchemaType("string")
  Scheduler: "scheduler",

  @summary("Visual style preset or artistic rendering mode.")
  @supportedJsonSchemaType("string")
  Style: "style",

  @summary("Encoded image file format (for example \"png\", \"jpeg\", \"webp\").")
  @supportedJsonSchemaType("string")
  OutputFormat: "outputFormat",

  @summary("Background rendering mode (for example \"transparent\", \"opaque\", \"auto\").")
  @supportedJsonSchemaType("string")
  Background: "background",

  @summary("Numeric content moderation or safety filtering tolerance level.")
  @supportedJsonSchemaType("integer")
  SafetyTolerance: "safetyTolerance",

  @summary("Numeric magnification multiplier for upscaling models (for example 2, 4, 1.5).")
  @doc("Extensions whose upstream API expects string labels such as \"2x\" convert at the request boundary.")
  @supportedJsonSchemaType("number")
  @roleExclusiveMinimum(0)
  UpscaleFactor: "upscaleFactor",
}
