# Generation parameter roles reference

> Canonical semantic roles for image generation parameters.

Defines the shared GenerationParameterRole enum and its JSON Schema type and value constraints used by both AI model parameter schemas and ViewKit recipe presentations.

## GenerationParameterRole

Canonical semantic roles for properties participating in image generation instructions.

Identifies the meaning of a generation parameter in AiModelImageGenerationSpecification.parameters (via semantics.role) and in ViewKit recipe elements (via role). Every role maps to a single JSON Schema type and optional universal value constraints.

| Member | Wire value | JSON Schema type | Constraints | Description |
| --- | --- | --- | --- | --- |
| `Prompt` | `prompt` | `string` | — | Primary or secondary textual prompt instruction. |
| `NegativePrompt` | `negativePrompt` | `string` | — | Text describing elements or traits to exclude from the generated image. |
| `PromptEnhancement` | `promptEnhancement` | `boolean` | — | Whether the provider rewrites or expands the prompt before generation. |
| `AspectRatio` | `aspectRatio` | `string` | — | Target width-to-height proportion (for example "16:9", "1:1"), independent of pixel count. Recommended canonical format is "W:H" or "auto", though provider-specific named presets are also permitted. |
| `Dimensions` | `dimensions` | `string` | pattern: `^(auto\|[1-9]\d*x[1-9]\d*)$` | Single combined width-by-height preset fixing both size and aspect ratio together (for example "1024x1024", "1536x1024", "auto"). |
| `Width` | `width` | `integer` | minimum: `1` | Explicit output image width in pixels (paired with Height). |
| `Height` | `height` | `integer` | minimum: `1` | Explicit output image height in pixels (paired with Width). |
| `Resolution` | `resolution` | `string` | — | Output pixel-area or density tier independent of aspect ratio (for example "1k", "2k", "4k", "auto"). |
| `Quality` | `quality` | `string` | — | Generation fidelity versus speed or cost tier (for example "low", "medium", "high", "quality", "fast"). |
| `Seed` | `seed` | `integer` | — | Deterministic random number generator seed for reproducible outputs. |
| `InferenceSteps` | `inferenceSteps` | `integer` | minimum: `1` | Number of iterative denoising or sampling steps. |
| `GuidanceScale` | `guidanceScale` | `number` | minimum: `0` | Strength of adherence to the prompt (classifier-free guidance / CFG scale). |
| `Strength` | `strength` | `number` | minimum: `0` | Transformation or denoising intensity when editing or transforming an input image. |
| `Sampler` | `sampler` | `string` | — | Sampling algorithm used during image synthesis. |
| `Scheduler` | `scheduler` | `string` | — | Noise schedule controlling step progression during synthesis. |
| `Style` | `style` | `string` | — | Visual style preset or artistic rendering mode. |
| `OutputFormat` | `outputFormat` | `string` | — | Encoded image file format (for example "png", "jpeg", "webp"). |
| `Background` | `background` | `string` | — | Background rendering mode (for example "transparent", "opaque", "auto"). |
| `SafetyTolerance` | `safetyTolerance` | `integer` | — | Numeric content moderation or safety filtering tolerance level. |
| `UpscaleFactor` | `upscaleFactor` | `number` | exclusiveMinimum: `0` | Numeric magnification multiplier for upscaling models (for example 2, 4, 1.5). Extensions whose upstream API expects string labels such as "2x" convert at the request boundary. |
