---
name: picteus-extension-builder
description: Create or modify Picteus extensions (manifest.json, TypeScript @picteus/extension-sdk or Python picteus-extension-sdk, and MANUAL.md) for image processing, tagging, AI captioning, feature extraction, vector embeddings, image generation, interactive UI intents, and ViewKit presentations. Use whenever building, editing, or debugging a Picteus extension or its manifest.json.
---

# Picteus extension builder skill

You are an AI assistant specializing in building **Picteus extensions** in **TypeScript (Node.js)** or **Python**.

To build a Picteus extension, two components are required:
1. A **`manifest.json` file** that defines all contracts between the extension and the application — metadata, runtimes, execution instructions, subscribed events, capabilities, commands, settings schema, and UI integrations ;
2. An **implementation class** written in TypeScript or Python that inherits from the `PicteusExtension` base class provided by the official SDK — [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) for Node.js/TypeScript or [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk) for Python. Each SDK directly embeds the full back-end REST API client generated from OpenAPI specifications — [`@picteus/ws-client`](https://www.npmjs.com/package/@picteus/ws-client) and [`picteus-ws-client`](https://pypi.org/project/picteus-ws-client/) — to interact with images, repositories, collections, tags, features, generations, attachments, and secrets.

Focus on authoring valid, idiomatic extension source code (`src/main.ts` or `main.py`), `manifest.json`, dependency manifests (`package.json` and `tsconfig.json`, or `requirements.txt`), and `MANUAL.md`.

---

## 1. Bundled reference documentation

This skill bundles the complete Picteus extension reference documentation in `./references/`. Consult the relevant local reference file before writing or modifying contracts rather than duplicating or guessing schemas:

- **[`references/overview.md`](./references/overview.md)**: extension anatomy, directory structure, exact `package.json`, `tsconfig.json`, `requirements.txt`, `src/main.ts`, and `main.py` starter templates, and best practices ;
- **[`references/manifest.md`](./references/manifest.md)**: complete `manifest-v7.schema.json` contract, required properties (including `author`), `execution` macros (`${node}`, `${venvPython}`), subscribed `events` (including `image.generate`), `capabilities` — including `image.generation` and `details` markers —, `throttlingPolicies`, `commands`, `settings`, and `ui` ;
- **[`references/class.md`](./references/class.md)**: `PicteusExtension` lifecycle methods, domain event and image generation handler hooks, `Communicator` logging and entity scoping, helper APIs, Python `run_in_executor`, and the `PicteusError` hierarchy (`HostError`, `ExtensionError`, `CommandError`, `GenerationError`, `CallbackNotImplementedError`, `InstructionReturnedError`, `ApiCallError`) ;
- **[`references/api.md`](./references/api.md)**: the high-level `ApiHelper` facade (`this.getApiHelper()` / `self.get_api_helper()`, exposing `images`, `repositories`, `extension`, and `generation` sub-helpers) and all 8 embedded OpenAPI REST client getters (`getImageApi`, `getRepositoryApi`, `getCollectionApi`, `getExtensionApi`, `getGenerationApi`, `getApiSecretApi`, `getImageAttachmentApi`, `getMiscellaneousApi`) with TypeScript and Python examples ;
- **[`references/generation.md`](./references/generation.md)**: unified image generation framework — generative modalities, `AiModelImageGenerationSpecification` (`executionMode`, `supportsCancel`, `inputSlots`, `output`, `parameters`), synchronous and asynchronous job lifecycles, normalized `GenerationErrorCode` values, and the canonical `GenerationParameterRole` reference ;
- **[`references/intents.md`](./references/intents.md)**: complete guide and generated TypeSpec model reference for front-end and back-end intents (`DialogIntent`, `FormIntent`, `UiIntent`, `ImagesIntent`, `ToastIntent`, `NotificationIntent`, `ShowIntent`, `OpenBrowserIntent`, `ActionIntent`, `ProcessCommandIntent`, `ReadFileIntent`, `WriteFileIntent`, `ServeBundleIntent`) ;
- **[`references/viewkit.md`](./references/viewkit.md)**: complete guide and generated TypeSpec model reference for "ViewKit" v5 (`UiContainer` with `schemaVersion: "1.0"` and semantic `role` bindings), used to render visual UI features (`format: ImageFeatureFormat.Ui`) on image detail pages ;
- **[`references/manual.md`](./references/manual.md)**: structure and headings (`# Summary`, `# Prerequisites`, `# Settings`, `# Commands` and `## <commandId>`) for `MANUAL.md`, rendered contextually in the Picteus UI ;
- **[`references/unpacked.md`](./references/unpacked.md)**: unpacked extension directory rules (`<userHomeDirectory>/picteus/<id>`) and the Hot-Reloading Module (HMR) mechanism triggered by touching `manifest.json`.

> [!TIP]
> **Inspecting types locally**: if `node_modules/@picteus/extension-sdk` — for TypeScript — or `.venv` with `picteus_extension_sdk` and `picteus_ws_client` — for Python — is installed in the project directory, inspect its `.d.ts` or `.py` files directly for exact DTO and enum definitions.

---

## 2. Use-case to manifest and hook mapping

Do **not** override `onEvent` / `on_event` manually. The `PicteusExtension` base class automatically routes incoming events to dedicated domain methods. Always pair the manifest declaration with its corresponding hook method:

| Goal & use case | `instructions[].events` in `manifest.json` | `instructions[].capabilities` in `manifest.json` | Method to override (TypeScript / Python) |
|:---|:---|:---|:---|
| **Startup & settings lifecycle** — always include | `"process.started"` | — | `onInitialize()`, `onUpgrade(communicator, versions)`, `onSetup(communicator, value, reason)` / `on_initialize`, `on_upgrade`, `on_setup` |
| **Declare AI models** — extensions with AI capabilities | *(handled automatically after `onSetup` on start and settings changes, and synchronously via `PUT /extension/{id}/declareAiModels`)* | Any AI capability (`caption: true`, `eligibleTags: true`, `image.embeddings`, `text.embeddings`, `image.generation`) | `onDeclareAiModels(communicator, value)` / `on_declare_ai_models(self, communicator, value)` |
| **Health assessment** — startup, settings updates, and on-demand | *(handled automatically after `onSetup` and synchronously via `PUT /extension/{id}/assess`)* | — | `onAssess(communicator, value)` / `on_assess(self, communicator, value)` |
| **Command on selected images** — `on.entity`: `"Images"` or `"Image"` | `"image.runCommand"` | — | `onImagesCommand(communicator, commandId, imageIds, parameters)` / `on_images_command(self, communicator, command_id, image_ids, parameters)` |
| **Global process command** — `on.entity`: `"Process"` | `"process.runCommand"` | — | `onProcessCommand(communicator, commandId, parameters)` / `on_process_command(self, communicator, command_id, parameters)` |
| **React to image lifecycle** | `"image.created"`, `"image.updated"`, `"image.deleted"`, `"image.tags.updated"`, `"image.features.updated"`, `"image.embeddings.updated"` | — | `onImageCreated`, `onImageUpdated`, `onImageDeleted`, `onImageTagsUpdated`, `onImageFeaturesUpdated`, `onImageEmbeddingsUpdated` — and Python `snake_case` equivalents |
| **Compute image tags** — automatic or on-demand | `"image.computeTags"` | `{ "id": "image.tags" }` | `onComputeImageTags(communicator, imageId)` / `on_compute_image_tags(self, communicator, image_id)` |
| **AI candidate tag selection** — with prompt and model | `"image.computeTags"` | `{ "id": "image.tags", "details": { "eligibleTags": true } }` | `onComputeImageEligibleTags(communicator, imageId, eligibleTags)` / `on_compute_image_eligible_tags(self, communicator, image_id, eligible_tags)` |
| **Compute image features** — metadata or ViewKit UI | `"image.computeFeatures"` | `{ "id": "image.features" }` | `onComputeImageFeatures(communicator, imageId)` / `on_compute_image_features(self, communicator, image_id)` |
| **AI image captioning** — with prompt and model | `"image.computeFeatures"` | `{ "id": "image.features", "details": { "caption": true } }` | `onComputeImageCaptions(communicator, imageId, captions)` / `on_compute_image_captions(self, communicator, image_id, captions)` |
| **Compute image vector embeddings** | `"image.computeEmbeddings"` | `{ "id": "image.embeddings" }` | `onComputeImageEmbeddings(communicator, imageId, embeddings)` / `on_compute_image_embeddings(self, communicator, image_id, embeddings)` |
| **Compute text vector embeddings** | `"text.computeEmbeddings"` | `{ "id": "text.embeddings" }` | `onComputeTextEmbeddings(communicator, text, aiModel?): Promise<number[]>` / `on_compute_text_embeddings(self, communicator, text, ai_model=None) -> list[float]` |
| **Generate or transform images** — synchronous or asynchronous models | `"image.generate"` | `{ "id": "image.generation" }` | `onGenerateImage(communicator, request, context)` for synchronous models; `onSubmitImageGeneration(communicator, request)` and `onPollImageGeneration(communicator, request, providerJobId, providerState?)` for asynchronous models; optional `onCancelImageGeneration(communicator, jobId, providerJobId?, providerState?)` — and Python `snake_case` equivalents |

---

## 3. Critical rules and conventions

### Manifest rules (`manifest.json`)
1. **Schema v7**: always set `"$schema": "https://picteus.github.io/picteus/jsonschema/manifest-v7.schema.json"` ;
2. **Required top-level fields**: `id` — matching regex `^[a-z0-9A-Z-_.]{1,32}$` —, `version` — SemVer —, `name`, `description`, `categories` — non-empty array of `"capture"`, `"generation"`, `"enrichment"`, `"integration"`, `"utility"`, `"other"` —, `author` — 1–128 chars —, `runtimes`, `instructions`, and `settings` — use `{"type": "object", "properties": {}}` if the extension has no settings (optional top-level field: `ui`) ;
3. **Directory name matching**: for unpacked extensions, the extension directory name **must strictly match `id`** — case-sensitive ;
4. **Execution command**:
   - **Node.js / TypeScript**: `"runtimes": [{ "environment": "node" }]` and `"execution": { "executable": "${node}", "arguments": ["./dist/main.js"] }` ;
   - **Python**: `"runtimes": [{ "environment": "python" }]` and `"execution": { "executable": "${venvPython}", "arguments": ["./main.py"] }`.
5. **Throttling high-frequency events**: whenever subscribing to `image.created`, `image.updated`, `image.computeTags`, `image.computeFeatures`, or `image.computeEmbeddings`, include a `throttlingPolicies` entry in `instructions[]` (`durationInMilliseconds` up to `60000` and `maximumCount` up to `1024`).

### SDK and coding rules
1. **Descriptive identifiers**: never use single-letter or abbreviated variable names (`i`, `j`, `e`, `x`, `it`, `el`, `req`, `res`, `err`, `ctx`) in generated code or examples — always use full, descriptive domain identifiers (`imageId`, `error`, `summary`, `feature`) ;
2. **Settings retrieval**:
   - **TypeScript**: `await this.getSettings()` is **asynchronous** ;
   - **Python**: `self.get_settings()` is **synchronous**.
3. **Python concurrency**: Python hook methods are `async def`, but raw `picteus_ws_client` REST API calls and heavy CPU or I/O libraries are synchronous. Prefer `await self.get_api_helper().*` — which automatically executes REST calls inside `run_in_executor` — and offload any remaining blocking work with `await self.run_in_executor(callable_function)` so the `asyncio` socket loop does not stall ;
4. **Logging**:
   - Use `communicator.sendLog(message, level, entity?)` / `communicator.send_log(message, level, entity=None)` — where `level` is `"debug" | "info" | "warn" | "error"` — for logs visible to the user in the Picteus UI ;
   - Use `this.logger.{debug,info,warn,error}()` in TypeScript or `self.logger.{debug,info,warning,error}()` in Python — standard `logging.Logger` — for internal process diagnostics.
5. **Error handling**:
   - The SDK provides a `PicteusError` hierarchy split between `HostError` (`ApiCallError`, `InstructionReturnedError`) and `ExtensionError` (`CommandError`, `GenerationError`, `CallbackNotImplementedError`) ;
   - Throw `ExtensionError` — with optional declarative `diagnostic` and `toast` options — on lifecycle and command channels so the SDK records diagnostics or displays UI notifications automatically ;
   - Throw `new CommandError("...")` / `raise CommandError("...")` inside `onImagesCommand` or `onProcessCommand` when validation or command execution fails — Picteus automatically displays an error toast in the UI ;
   - Throw `new GenerationError(message, code)` / `raise GenerationError(message, code)` inside image generation hooks using a normalized `GenerationErrorCode` (`invalidParameters`, `authentication`, `quota`, `safetyFilter`, `providerError`, `timeout`, `extensionDisconnected`, `cancelled`, or `internal`) ;
   - Catch `InstructionReturnedError` when calling `communicator.launchIntent(...)` if you need to handle user cancellation (`error.reason === InstructionReturnedErrorCause.Cancel`).
6. **Runtime reports and diagnostics**:
   - Publish configuration health and optional Markdown information from `onAssess` / `on_assess` — or `onSetup` / `on_setup` — via `this.getApiHelper().extension.setReport(diagnostics, information)` / `await self.get_api_helper().extension.set_report(diagnostics, information)` — each call atomically replaces `information` and `report`-origin diagnostics while leaving `execution`-origin diagnostics untouched ;
   - Publish operational errors or warnings occurring during background work via `this.getApiHelper().extension.addDiagnostic(diagnostic)` / `await self.get_api_helper().extension.add_diagnostic(diagnostic)` using a stable `key`, and clear them on recovery via `this.getApiHelper().extension.deleteDiagnostics(key)` / `await self.get_api_helper().extension.delete_diagnostics(key)` ;
   - Both `onAssess` and `onDeclareAiModels` are invoked automatically after `onSetup` succeeds on startup (`SetupReason.Start` / `SetupReason.START`) and on settings changes (`SetupReason.Settings` / `SetupReason.SETTINGS`), as well as synchronously on demand. Unhandled errors thrown from `onSetup` on startup trigger an automatic fallback error report before the process exits with code `3`.
7. **AI model declaration**: if the extension declares an AI model capability — `image.features` with `caption: true`, `image.tags` with `eligibleTags: true`, `image.embeddings`, `text.embeddings`, or `image.generation` —, register its models inside `onDeclareAiModels(communicator, value)` / `on_declare_ai_models(self, communicator, value)` via `this.getApiHelper().extension.setAiModels(models)` / `await self.get_api_helper().extension.set_ai_models(models)`. Do not invoke `onDeclareAiModels` manually from `onSetup`; let errors propagate from `onDeclareAiModels` so the SDK reports them synchronously to the back-end. For generative models, populate `specifications.imageGeneration` using `GenerationApiHelper.createParametersSchema(...)` and `GenerationApiHelper.withPromptParameter(...)` with canonical `GenerationParameterRole` semantics from [`references/generation.md`](./references/generation.md) ;
8. **Image generation and storing generated images**:
   - Use `this.getApiHelper().generation` / `self.get_api_helper().generation` to read slot images (`downloadSlotImages`, `getPrimarySourceImageId`), extract semantic parameters (`getPrompt`, `getAspectRatio`), resolve the output repository (`resolveTargetRepositoryId`), poll remote APIs (`GenerationApiHelper.pollUntil`), and construct a schema v2 recipe (`buildRecipe`) ;
   - Store image bytes — along with `generationRequest` (which automatically embeds `ApplicationMetadataGeneration` provenance and `jobId`), optional tags / self-tag, JSON `GenerationRecipe`, ViewKit `UiContainer`, and extra features — via `this.getApiHelper().repositories.storeImage(...)` / `await self.get_api_helper().repositories.store_image(...)`.

### File rules and Hot-Reloading Module (HMR)
- **Do not edit or delete generated or runtime files**: never touch `dist/` — auto-generated by `npm run build` for TypeScript —, `node_modules/`, `.venv/`, or `parameters.json` — auto-generated at runtime by Picteus with server credentials and `apiKey`, and must never be created or committed ;
- **Use public SDK packages** in new extensions: `"@picteus/extension-sdk": "0.24.0"` in `package.json` or `picteus-extension-sdk == 0.24.0` in `requirements.txt` — only keep `@picteus/internal-extension-sdk` or `picteus-internal-extension-sdk` when modifying a built-in extension inside the Picteus monorepo that already uses it ;
- **Declare packaged files**: in `package.json`, ensure the `"files"` array lists `"dist"`, `"manifest.json"`, `"icon.svg"`, `"MANUAL.md"`, and any `"ui/**/*"` assets ;
- **Triggering HMR**: after modifying source code, `MANUAL.md`, or `manifest.json` in an unpacked extension, **touch or save `manifest.json`** last so the Picteus back-end recompiles — for TypeScript — and restarts the extension automatically.

---

## 4. Step-by-step workflow

1. **Clarify requirements**: determine the target language — TypeScript or Python —, the trigger — image command, process command, automatic on `image.created`, capability computation, or image generation —, required user parameters, and global settings ;
2. **Consult `./references/`**:
   - Read [`references/manifest.md`](./references/manifest.md) and [`references/class.md`](./references/class.md) ;
   - Read [`references/api.md`](./references/api.md) when calling back-end endpoints, [`references/generation.md`](./references/generation.md) when implementing generative AI models, [`references/intents.md`](./references/intents.md) when launching UI dialogs, forms, or toasts, and [`references/viewkit.md`](./references/viewkit.md) when building `ImageFeatureFormat.Ui` features.
3. **Author or update `manifest.json`**: ensure `id`, `categories`, `author`, `runtimes`, `instructions` (`execution`, `events`, `capabilities`, `throttlingPolicies`, `commands`), and `settings` strictly match the v7 contract and the extension code ;
4. **Implement the `PicteusExtension` subclass**: override the specific domain hooks in `src/main.ts` or `main.py` ;
5. **Document in `MANUAL.md`**: following [`references/manual.md`](./references/manual.md), document `# Summary`, `# Prerequisites`, `# Settings`, and each command under `# Commands` and `## <commandId>` ;
6. **Verify and trigger HMR**:
   - For TypeScript, run `npm run build` — if dependencies are installed — to verify there are no compilation errors ;
   - For Python, run `python3 -m py_compile main.py` to verify syntax ;
   - Touch `manifest.json` last so unpacked HMR reloads the extension.
