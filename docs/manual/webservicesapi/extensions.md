# Extensions

> Extension endpoints install, build, compile, configure, run, and remove Picteus extensions:

| Method | Endpoint | Purpose |
|:---|:---|:---|
| `GET` | `/extension/list` | Lists installed extensions. |
| `GET` | `/extension/{id}/get` | Gets an extension. |
| `POST` | `/extension/install` | Installs an extension archive. |
| `PUT` | `/extension/{id}/installChromeExtension` | Installs an extension browser component. |
| `DELETE` | `/extension/{id}/uninstall` | Uninstalls an extension. |
| `PUT` | `/extension/{id}/changeState` | Changes an extension state. |
| `PUT` | `/extension/{id}/update` | Updates an extension. |
| `PUT` | `/extension/{id}/compile` | Compiles an extension. |
| `PUT` | `/extension/build` | Builds an extension. |
| `POST` | `/extension/generate` | Generates extension scaffolding. |
| `GET` | `/extension/getConfiguration` | Gets extension configuration. |
| `GET` | `/extension/{id}/getSettings` | Gets extension settings. |
| `PUT` | `/extension/{id}/setSettings` | Sets extension settings. |
| `PUT` | `/extension/{id}/resetSettings` | Resets extension settings. |
| `GET` | `/extension/listAiModels` | Lists AI models declared by installed extensions. |
| `PUT` | `/extension/{id}/setAiModels` | Sets the AI models declared by an extension. |
| `PUT` | `/extension/{id}/declareAiModels` | Requests an enabled, connected extension with AI model capabilities to re-declare its AI models and returns them. |
| `GET` | `/extension/listReports` | Lists runtime reports — information and diagnostics — published by installed extensions. |
| `PUT` | `/extension/{id}/setReport` | Sets an extension's runtime report — information and report-origin diagnostics. |
| `PUT` | `/extension/{id}/addDiagnostics` | Adds or updates keyed execution-origin diagnostics reported by an extension. |
| `DELETE` | `/extension/{id}/deleteDiagnostics` | Deletes execution-origin diagnostics reported by an extension. |
| `PUT` | `/extension/{id}/assess` | Requests an enabled, connected extension to re-assess its configuration and returns the updated report. |
| `GET` | `/extension/{id}/getCaptionInstructions` | Gets the extension's caption instructions. |
| `PUT` | `/extension/{id}/setCaptionInstructions` | Sets the extension's caption instructions. |
| `GET` | `/extension/{id}/getEligibleTagsInstructions` | Gets the extension's eligible-tag instructions. |
| `PUT` | `/extension/{id}/setEligibleTagsInstructions` | Sets the extension's eligible-tag instructions. |
| `GET` | `/extension/{id}/getEmbeddingInstructions` | Gets the extension's embedding instructions. |
| `PUT` | `/extension/{id}/setEmbeddingInstructions` | Sets the extension's embedding instructions. |
| `GET` | `/extension/activities` | Reports extension activities. |
| `PUT` | `/extension/{id}/runImageCommand` | Runs an extension command on images. |
| `PUT` | `/extension/{id}/runProcessCommand` | Runs an extension command for the process. |
| `PUT` | `/extension/{id}/synchronize` | Synchronizes images through an extension. |

See the [extensions documentation](../../extensions/guide.md) for extension authoring concepts. Endpoint contracts are defined in [`back-end/openapi.json`](https://github.com/picteus/picteus/blob/main/back-end/openapi.json).

## AI models and capability instructions

Extensions that declare at least one AI model capability — captions, eligible tags, image embeddings, text embeddings, or `image.generation` — register their available AI models and supported modalities via `PUT /extension/{id}/setAiModels`. Models declaring a generation modality — `image.generation`, `image.editing`, `image.inpainting`, `image.outpainting`, `image.upscaling`, or `image.backgroundRemoval` — must include an `imageGeneration` entry under `specifications` — up to 64 KB serialized — describing their execution mode, typed input slots, output constraints, and parameter schema with canonical semantic roles; see [Image generation](../generation.md). `PUT /extension/{id}/declareAiModels` asks an enabled, connected extension with AI model capabilities to re-declare its models synchronously: it dispatches `extension.declareAiModels`, waits for completion, and returns `200 OK` with the declared `ExtensionAiModel[]` — or an error response if declaration fails. The back-end also triggers AI model declaration automatically after `onSetup` succeeds on startup and when settings change. When `setAiModels` changes the stored model set or prunes instructions referencing removed models, the back-end emits an `extension.aiModels` Socket.IO event carrying `{ id }`. Extension API keys receive `extension:aimodels:write` scoped to their own extension identifier; listing AI models requires `extension:aimodels:read`, and triggering declaration requires `extension:manage`. See [lifecycle methods to override](../../extensions/reference/class.md#lifecycle-methods-to-override) for the `onDeclareAiModels` / `on_declare_ai_models` hook behavior.

For an extension that supports captions, eligible tags, or embeddings, the corresponding instruction endpoints get or replace its configured model instructions. Instructions include the selected model and whether it is enabled and should run automatically during image indexing. Caption and eligible-tag instructions also include their question; eligible-tag instructions include the candidate tags.

For embedding behavior and model modalities, see [Embeddings](../embedding.md#model-instructions). Endpoint payloads and scopes are defined in the [generated API reference](reference/picteus).

## Runtime reports, diagnostics, and assessment

Running extensions can publish ephemeral runtime reports held in memory by the back-end and listed across installed extensions via `GET /extension/listReports`. Each extension report combines optional Markdown **information** with two isolated diagnostic buckets distinguished by `origin`:

- **report-origin diagnostics** — `origin: "report"`, up to 8 items — published together with optional Markdown information via `PUT /extension/{id}/setReport`. Each `setReport` call atomically replaces the extension's information — omitting `information` clears it — and its `report`-origin diagnostics while leaving `execution`-origin diagnostics untouched; publishing an empty report still records a report snapshot with its `date` timestamp;
- **execution-origin diagnostics** — `origin: "execution"`, up to 32 distinct keys — structured warnings and errors carrying a mandatory `key`, appended or overwritten in place by `key` via `PUT /extension/{id}/addDiagnostics` and removed selectively — by `key`, `concern`, or both — or in full via `DELETE /extension/{id}/deleteDiagnostics`. Neither `addDiagnostics` nor `deleteDiagnostics` ever modifies `information` or `report`-origin diagnostics.

`PUT /extension/{id}/assess` asks an enabled, connected extension to re-evaluate its configuration via `onAssess` / `on_assess` synchronously, waits for completion, and returns `200 OK` with the updated `ExtensionReport` — failing with an internal error if the extension completes without publishing a report. All stored report state is cleared when an extension stops, restarts, or is uninstalled — and on back-end shutdown — while reports published before an unexpected process crash are retained until the extension is stopped or restarted. Extension API keys receive `extension:report:write` scoped to their own extension identifier; listing reports requires `extension:report:read`, and triggering assessment requires `extension:manage`. Endpoint payloads, limits, and scopes are defined in the [generated API reference](reference/picteus).

## Extension synchronization

`PUT /extension/{id}/synchronize` asks the enabled extension to process library images for its declared image
capabilities. Installing, updating, or enabling an extension does not synchronize existing library images automatically —
synchronization runs only when explicitly requested. The back-end schedules image capability events for images that do
not yet have results from that extension. See
[Computing and updating enrichment facets](../facets.md#computing-and-updating-enrichment-facets) for how the extension
computes and writes those results.

## Installing and updating extensions

Picteus provides two special web services for extending the application runtime:

- `POST /extension/install` installs an extension;
- `PUT /extension/{id}/update` updates an installed extension.

These services enable the application runtime to be augmented with new capabilities, integrations, processing workflows, and user-interface features without modifying the Picteus core. By allowing extensions to be installed and updated through the back-end API, they provide deep flexibility for adapting the application to different tools, automation requirements, and domain-specific workflows.
