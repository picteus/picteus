# Class

> Every Picteus extension must define an implementation class that inherits from the `PicteusExtension` base class provided by the official SDK. This class acts as the core entry point of your extension, overloading lifecycle hooks, subscribing to domain events, handling UI commands, and coordinating interactions with the Picteus application.

The `PicteusExtension` class is available for both supported runtimes:
- **TypeScript / Node.js**: `PicteusExtension` from [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) ;
- **Python**: `PicteusExtension` from [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk).

---

## Class hierarchy & instantiation

To create an extension, declare a class that extends `PicteusExtension` and instantiate it in your extension entry point file:

```typescript
// TypeScript entry point (src/main.ts)
import { PicteusExtension } from "@picteus/extension-sdk";

class MyExtension extends PicteusExtension
{
  // Overload lifecycle & event methods here
}

new MyExtension().run().catch((error) =>
{
  console.error(error);
  process.exit(1);
});
```

```python
# Python entry point (main.py)
import asyncio
from picteus_extension_sdk import PicteusExtension

class MyExtension(PicteusExtension):
    # Overload lifecycle & event methods here
    pass

if __name__ == "__main__":
    asyncio.run(MyExtension().run())
```

---

## Lifecycle methods to override

The base class provides several lifecycle methods that your implementation class can override to handle startup, configuration, health assessment, updates, and graceful shutdown:

| Method (TypeScript) | Method (Python) | Trigger & responsibility |
|:---|:---|:---|
| `onInitialize(): Promise<boolean>` | `async on_initialize(self) -> bool` | Called at process startup before socket connection. Return `true` to establish the WebSocket connection, or `false` for standalone jobs. |
| `onUpgrade(communicator: Communicator, versions: Versions): Promise<void>` | `async on_upgrade(self, communicator: Communicator, versions: Versions) -> None` | Triggered when the extension version is installed or upgraded — comparing `versions.previous` and `versions.current`. |
| `onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>` | `async on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None` | Called on startup when the server sends `extension.ready` — `SetupReason.Start` / `SetupReason.START` — and whenever the user updates extension settings — `SetupReason.Settings` / `SetupReason.SETTINGS` —, receiving the settings directly without calling `getSettings()`. |
| `onDeclareAiModels(communicator: Communicator, value: SettingsValue): Promise<void>` | `async on_declare_ai_models(self, communicator: Communicator, value: SettingsValue) -> None` | Called automatically by the back-end after `onSetup` succeeds on startup — `SetupReason.Start` / `SetupReason.START` — and after `onSetup` succeeds on settings changes — `SetupReason.Settings` / `SetupReason.SETTINGS` —, as well as synchronously on demand via `PUT /extension/{id}/declareAiModels`, for extensions declaring at least one AI model capability — `image.features` with `caption: true`, `image.tags` with `eligibleTags: true`, `image.embeddings`, `text.embeddings`, or `image.generation`. Use it to discover and register available AI models via `setAiModels` / `set_ai_models`. Extensions do not need to invoke `onDeclareAiModels` manually from `onSetup`. |
| `onAssess(communicator: Communicator, value: SettingsValue): Promise<void>` | `async on_assess(self, communicator: Communicator, value: SettingsValue) -> None` | Called automatically by the SDK after `onSetup` succeeds on startup and on settings updates, as well as synchronously on demand when the server sends `extension.assess` via `PUT /extension/{id}/assess`, to evaluate the extension's configuration and publish a fresh report via `setReport`. |
| `onTerminate(): Promise<void>` | `async on_terminate(self) -> None` | Called when the process receives `SIGTERM`. Use for resource cleanup — closing database handles, releasing child processes. |

If `onSetup` throws an unhandled error on startup — `SetupReason.Start` / `SetupReason.START` —, the SDK publishes a fallback error report via `setReport` before terminating the process with exit code `3`; the back-end retains that crash report until the extension is stopped or restarted. If `onSetup` throws on a settings update — `SetupReason.Settings` / `SetupReason.SETTINGS` —, the SDK publishes a fallback error report via `setReport`, skips the subsequent `onAssess` and automatic `onDeclareAiModels` calls, and keeps the extension process running. If `onAssess` throws, the SDK publishes a fallback error report via `setReport` and keeps the extension process running — `PUT /extension/{id}/assess` returns that fallback `ExtensionReport`. If `onDeclareAiModels` throws, the SDK returns the failure message synchronously to the back-end without modifying the runtime report and keeps the extension process running — `PUT /extension/{id}/declareAiModels` returns an error response while preserving previously declared models and capability instructions. When a dynamic extension has no configured client — for example, a missing API key or server URL — `onDeclareAiModels` should return early without calling `setAiModels` / `set_ai_models`; when querying an upstream provider or server fails, it should throw so the error is surfaced to the caller without overwriting previously declared models.

---

## The `Communicator`

The SDK passes a `Communicator` instance to lifecycle hooks and event handlers that accept one. Use it to send
user-visible logs and notifications or to launch an intent that requests a user interaction. In TypeScript, the
communicator is provided as a handler argument; in Python, it is provided as the `communicator` argument.

| Method (TypeScript)                | Method (Python)                         | Purpose                                                                                                                                                   |
|:-----------------------------------|:----------------------------------------|:----------------------------------------------------------------------------------------------------------------------------------------------------------|
| `sendLog(message, level, entity?)` | `send_log(message, level, entity=None)` | Sends a log with level `debug`, `info`, `warn`, or `error`. An optional entity can associate the log with an image, repository, or collection.            |
| `forEntity(entity)`                | `for_entity(entity)`                    | Sets the entity context for subsequent logs sent through this communicator and returns the same communicator.                                             |
| `sendNotification(value)`          | `send_notification(value)`              | Sends a notification object to the application.                                                                                                           |
| `launchIntent(intent)`             | `launch_intent(intent)`                 | Requests a user interaction, such as a dialog, form, or toast. TypeScript resolves the returned promise with the intent result; Python awaits the result. |

For image tag, feature, and embedding computation events, the SDK initializes the communicator with the image entity
from the event. Logs sent through it automatically carry that entity. You can override the context for subsequent logs
with `forEntity()` / `for_entity()`; alternatively, pass an entity directly to `sendLog()` / `send_log()` for a single
log. Supported entity values have a `type` of `"image"`, `"repository"`, or `"collection"` and the corresponding entity
`id`. Logs sent without an entity context retain the existing payload format.

```typescript
protected async onImageCreated(communicator: Communicator, imageId: string): Promise<void>
{
  communicator.forEntity({ type: "image", id: imageId });
  communicator.sendLog("Processing the image", "info");
}
```

```python
async def on_image_created(self, communicator: Communicator, image_id: str) -> None:
    communicator.for_entity({"type": "image", "id": image_id})
    communicator.send_log("Processing the image", "info")
```

---

## Event routing & domain handlers

The base class implements `onEvent` / `on_event`, which automatically dispatches incoming events to specialized domain handler methods. You should override these individual hook methods directly rather than overriding `onEvent` / `on_event`:

### Image lifecycle events

| Method (TypeScript) | Method (Python) | Description |
|:---|:---|:---|
| `onImageCreated(communicator, imageId)` | `on_image_created(self, communicator, image_id)` | Fired when a new image is ingested into the application. |
| `onImageUpdated(communicator, imageId)` | `on_image_updated(self, communicator, image_id)` | Fired when image metadata or image content is updated. |
| `onImageDeleted(communicator, imageId)` | `on_image_deleted(self, communicator, image_id)` | Fired when an image is deleted from the repository. |
| `onImageTagsUpdated(communicator, imageId)` | `on_image_tags_updated(self, communicator, image_id)` | Fired when user or system tags on an image change. |
| `onImageFeaturesUpdated(communicator, imageId)` | `on_image_features_updated(self, communicator, image_id)` | Fired when extracted image features are modified. |
| `onImageEmbeddingsUpdated(communicator, imageId)` | `on_image_embeddings_updated(self, communicator, image_id)` | Fired when vector embeddings for an image are modified. |

### Computation & AI capabilities

| Method (TypeScript) | Method (Python) | Description |
|:---|:---|:---|
| `onComputeImageTags(communicator, imageId)` | `on_compute_image_tags(self, communicator, image_id)` | Triggered on `image.computeTags` to generate tags for an image. |
| `onComputeImageEligibleTags(communicator, imageId, eligibleTags)` | `on_compute_image_eligible_tags(self, communicator, image_id, eligible_tags)` | Triggered on `image.computeTags` when the `image.tags` capability declares `details: { eligibleTags: true }`, passing candidate tags and AI model prompts (`ComputeImageEligibleTags[]`). |
| `onComputeImageFeatures(communicator, imageId)` | `on_compute_image_features(self, communicator, image_id)` | Triggered on `image.computeFeatures` to extract structured features or metadata for an image. |
| `onComputeImageCaptions(communicator, imageId, captions)` | `on_compute_image_captions(self, communicator, image_id, captions)` | Triggered on `image.computeFeatures` when the `image.features` capability declares `details: { caption: true }`, passing AI model prompts (`ComputeImageCaption[]`). |
| `onComputeImageEmbeddings(communicator, imageId, embeddings)` | `on_compute_image_embeddings(self, communicator, image_id, embeddings)` | Triggered on `image.computeEmbeddings` to compute image vectors for the requested AI models. `embeddings` contains `ComputeImageEmbedding` entries with an `aiModel`. |
| `onComputeTextEmbeddings(communicator, text, aiModel?)` | `on_compute_text_embeddings(self, communicator, text, ai_model=None)` | Triggered on `text.computeEmbeddings` to compute text embeddings for the selected AI model — returns `number[]` / `list[float]`. |

### Image generation handlers

Extensions declaring the `image.generation` capability and subscribing to `image.generate` implement either the synchronous hook or the asynchronous submit/poll hooks depending on each model's declared `executionMode`. The SDK automatically forwards progress, submission handoffs, output image IDs, and errors to the `/generation` endpoints:

| Method (TypeScript) | Method (Python) | Description |
|:---|:---|:---|
| `onGenerateImage(communicator, request, context)` | `on_generate_image(self, communicator, request, context)` | Triggered on `image.generate` in `"execute"` mode for `synchronous` models. Receives `ImageGenerationContext` — exposing `signal` as `AbortSignal` in TypeScript or `cancel_event` as `asyncio.Event` in Python, plus `reportProgress` / `report_progress` — and returns `ImageGenerationResult` with `outputImageIds` and optional `usage`. |
| `onSubmitImageGeneration(communicator, request)` | `on_submit_image_generation(self, communicator, request)` | Triggered on `image.generate` in `"submit"` mode for `asynchronous` models. Returns `ImageGenerationSubmitResult` with `status: "submitted"` — `providerJobId`, optional `providerState`, `pollIntervalMilliseconds`, `progress` — or `status: "completed"` — `outputImageIds`, optional `usage`. |
| `onPollImageGeneration(communicator, request, providerJobId, providerState?)` | `on_poll_image_generation(self, communicator, request, provider_job_id, provider_state=None)` | Triggered on `image.generate.poll` by the back-end poller. Returns `ImageGenerationPollResult` with `status: "pending"`, `"completed"`, or `"failed"`. |
| `onCancelImageGeneration(communicator, jobId, providerJobId?, providerState?)` | `on_cancel_image_generation(self, communicator, job_id, provider_job_id=None, provider_state=None)` | Triggered on `image.generate.cancel`. Synchronous models may rely on `context.signal` / `context.cancel_event` without overriding this method; asynchronous models declaring `supportsCancel: true` should override it to cancel the remote provider job. |

See [Image generation](../../manual/generation.md) for the end-to-end job lifecycle and [`GenerationApiHelper`](./api.md#generation-sub-helper--generationapihelper) for slot, repository, recipe, and polling utilities.

### Command execution handlers

| Method (TypeScript) | Method (Python) | Description |
|:---|:---|:---|
| `onImagesCommand(communicator, commandId, imageIds, parameters)` | `on_images_command(self, communicator, command_id, image_ids, parameters)` | Triggered when a user executes a command on one or more selected images (`image.runCommand`). |
| `onProcessCommand(communicator, commandId, parameters)` | `on_process_command(self, communicator, command_id, parameters)` | Triggered when a user executes a global process-level command (`process.runCommand`). |

---

## Helper APIs & utilities

The base class provides several static and instance helper methods to simplify common operations:

- `this.getApiHelper()` / `self.get_api_helper()`: returns the lazily instantiated extension-scoped [`ApiHelper`](./api.md#high-level-apihelper-facade) exposing `images`, `repositories`, `extension`, and `generation` sub-helpers for common back-end REST operations ;
- `PicteusExtension.getManifest()` / `PicteusExtension.get_manifest()`: reads and parses the current `manifest.json` ;
- `PicteusExtension.getSdkVersion()` / `PicteusExtension.get_sdk_version()`: returns the SDK version string ;
- `PicteusExtension.getExtensionHomeDirectoryPath()` / `PicteusExtension.get_extension_home_directory_path()`: returns the extension's working root path ;
- `PicteusExtension.getCacheDirectoryPath()` / `PicteusExtension.get_cache_directory_path()`: returns the path to the `.cache` directory ;
- `await this.getSettings()` — async in TypeScript — / `self.get_settings()` — synchronous in Python —: retrieves the current persistent user settings for this extension;
- `await self.run_in_executor(operation)` — Python only —: runs a synchronous or CPU-bound callable in the extension's thread pool executor so it does not block the `asyncio` event loop;
- `this.logger` / `self.logger`: process logger with leveled logging — `debug`, `info`, `warn`, `error` in TypeScript; standard `logging.Logger` with `debug`, `info`, `warning`, `error` in Python.

---

## Error handling

The SDK defines a structured error hierarchy rooted at `PicteusError`, separated into host-originated errors — `HostError` — and extension-originated errors — `ExtensionError`:

- **`HostError`** — errors originating from Picteus host interactions:
  - **`ApiCallError`**: thrown when a back-end REST API call returns an HTTP status $\ge 400$, exposing structured `details` with `status`, `code`, and `message`;
  - **`InstructionReturnedError`**: thrown when an intent launched via `communicator.launchIntent` / `communicator.launch_intent` is canceled by the user — `reason: InstructionReturnedErrorCause.Cancel` / `CANCEL` — or rejected due to a back-end error — `reason: InstructionReturnedErrorCause.Error` / `ERROR`;
- **`ExtensionError`** — errors thrown by extension code, accepting optional declarative `diagnostic` — `ExtensionErrorDiagnostic` — and `toast` — `ExtensionErrorToast` — options processed automatically by the SDK on lifecycle and command channels:
  - **`CommandError`**: subclass of `ExtensionError` defaulting `toast` to `{ type: "error" }`. Throw it during `onImagesCommand` or `onProcessCommand` so the SDK displays an error toast notification to the user automatically;
  - **`GenerationError`**: subclass of `ExtensionError` carrying a normalized `code: GenerationErrorCode` — `invalidParameters`, `authentication`, `quota`, `safetyFilter`, `providerError`, `timeout`, `extensionDisconnected`, `cancelled`, or `internal`. When thrown inside an image generation hook, the SDK reports that normalized error code directly on the generation job;
  - **`CallbackNotImplementedError`**: thrown by default base-class domain handlers when an extension subscribes to an event without overriding the corresponding method.
