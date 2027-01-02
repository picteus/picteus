# Image generation

> Picteus provides a unified image generation framework that orchestrates AI image creation and transformation jobs across
> installed extensions. Instead of binding the interface to a single provider or local runtime, extensions declare
> generative AI models and their technical specifications, and the Picteus back-end validates requests, persists jobs,
> schedules execution, tracks progress, and handles cancellation and recovery.

---

## Generative modalities and model specifications

An extension participates in image generation by declaring the `image.generation` capability in its `manifest.json` and
registering AI models with one or more generation modalities:

- `image.generation` — text-to-image synthesis;
- `image.editing` — prompt-guided editing of existing images;
- `image.inpainting` — masked regional regeneration;
- `image.outpainting` — canvas expansion beyond existing borders;
- `image.upscaling` — resolution enhancement;
- `image.backgroundRemoval` — subject isolation and background removal.

Each generative AI model must also publish an `AiModelImageGenerationSpecification` under
`specifications.imageGeneration`, describing its contract so the back-end can validate incoming requests and the
front-end can render model-specific controls:

| Property | Purpose |
|:---|:---|
| `executionMode` | Declares whether the extension runs jobs in `synchronous` or `asynchronous` mode. |
| `supportsCancel` | Indicates whether the extension supports cooperative or remote cancellation of in-flight jobs. |
| `inputSlots` | Declares typed input media slots — each with an `id`, display `label`, semantic `role` among `source`, `reference`, `mask`, `style`, `character`, `control`, `lighting`, `background`, and `other`, accepted media formats, and `minimumCount` / `maximumCount` bounds. |
| `output` | Lists supported output `ImageFormat` values and the `maximumCount` of images produced per job. |
| `parameters` | Defines model-specific parameters using the shared JSON Schema form contract — including textual prompts declared with `semantics: { role: "prompt" }` and other canonical semantic roles such as `negativePrompt`, `aspectRatio`, `dimensions`, `seed`, and `quality`; see [Generation parameter roles reference](../extensions/reference/generation/parameter-roles.md). The back-end extracts the first non-empty `prompt`-role parameter value onto `GenerationJob.prompt` for job summaries and search. |

---

## Execution modes

Generative models operate in one of two execution modes:

- **`synchronous` mode**: the back-end dispatches an `image.generate` event in `"execute"` mode. The extension runs the
  generation, optionally reports intermediate progress, stores output images into a repository, and reports completion
  or failure;
- **`asynchronous` mode**: the back-end dispatches an `image.generate` event in `"submit"` mode. The extension submits
  the task to a remote provider and calls `PUT /generation/{id}/submit` with a `providerJobId` and optional opaque
  `providerState` — up to 16 KB serialized —, releasing its execution slot. The back-end poller then periodically
  dispatches `image.generate.poll` events until the extension reports completion or failure.

---

## Job lifecycle and resilience

Every generation request is persisted in the `GenerationJob` SQLite table and moves through well-defined states:

| Status | Meaning |
|:---|:---|
| `queued` | Validated and persisted, waiting for an available execution slot on the owning extension. |
| `running` | Dispatched to the extension and actively executing or submitting. |
| `polling` | Submitted to a remote provider and monitored periodically by the back-end poller. |
| `cancelling` | Cancellation has been requested and forwarded to the extension while awaiting confirmation. |
| `completed` | Finished successfully; `outputAssets` references the stored images and optional `usage` metrics are recorded. |
| `failed` | Terminated with a normalized `GenerationErrorCode` and human-readable message. |
| `cancelled` | Terminated after user cancellation or a cooperative cancellation report. |

Failure causes are categorized with normalized `GenerationErrorCode` values: `invalidParameters`, `authentication`,
`quota`, `safetyFilter`, `providerError`, `timeout`, `extensionDisconnected`, `cancelled`, and `internal`.

The back-end enforces lifecycle guarantees across restarts, disconnections, and retries:

- **dispatch on reconnect**: queued jobs for an offline extension wait in `queued` state and are dispatched automatically
  when the extension connects;
- **polling resilience**: asynchronous `polling` jobs survive back-end restarts and extension disconnects — polling
  resumes automatically when the extension reconnects, up to a default maximum polling duration of 30 minutes;
- **crash recovery**: if the back-end restarts while jobs are in `running` or `cancelling` state, startup recovery
  transitions them to `failed` — with `extensionDisconnected` — or `cancelled`;
- **disconnect handling**: if an extension disconnects while running a job, `running` jobs fail with
  `extensionDisconnected`, while `polling` jobs remain intact for resumption; uninstalling an extension fails all of its
  non-terminal jobs;
- **cooperative cancellation**: cancelling a `queued` job — or a job whose extension is offline or whose model does not
  set `supportsCancel` — transitions it to `cancelled` immediately; otherwise, the back-end transitions the job to
  `cancelling`, sends `image.generate.cancel`, and forces `cancelled` if the extension does not finalize within the
  15-second grace period;
- **retry and cleanup**: `failed` and `cancelled` jobs can be retried, which clones their original parameters into a
  fresh `queued` job. Terminal jobs — `completed`, `failed`, or `cancelled` — can be deleted from job history without
  deleting their stored output images.

---

## Output provenance and real-time updates

Generated images are stored into the caller's `targetRepositoryId` or a repository chosen by the extension — typically
the source image's repository or the extension's dedicated repository. Extensions record generation provenance as a
[generation recipe](recipe.md) and, when supported by the image format, embed it together with
`ApplicationMetadataGeneration` provenance — `aiModelTechnicalId` and optional `inputSlots` — in the file's
[application metadata](application-metadata.md) along with parent image lineage, enabling remixing even without a local
`GenerationJob` record.

Every job creation, state transition, progress update, and deletion emits `generation.created`, `generation.updated`,
and `generation.deleted` Socket.IO events so the front-end updates active jobs, history, and newly produced assets in
real time.

---

## Related documentation

- [Web services API — Generations](webservicesapi/generations.md) — HTTP endpoints, query filters, and scopes;
- [Image generation recipes](recipe.md) — structured provenance format attached to generated images;
- [Databases](databases.md) — `GenerationJob` and `AiModel` persistence in SQLite;
- [Extension class reference](../extensions/reference/class.md#image-generation-handlers) — SDK hooks for implementing
  synchronous and asynchronous image generation;
- [Extension API reference](../extensions/reference/api.md#generation-sub-helper--generationapihelper) —
  `GenerationApiHelper` utilities for input slots, target repositories, recipes, and polling;
- [Generation parameter roles reference](../extensions/reference/generation/parameter-roles.md) — canonical semantic
  roles and constraints shared by model parameter schemas and ViewKit recipe elements.
