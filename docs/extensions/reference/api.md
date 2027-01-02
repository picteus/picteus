# API

> Picteus extension SDKs embed the entirety of the back-end REST web services API, completely generated from OpenAPI specifications. Extensions can interact with any back-end resource — images, repositories, collections, tags, features, secrets — without requiring manual HTTP request configuration.

For a comprehensive functional description of the underlying API, its endpoints, and data contracts, refer to the [Web services API](../../manual/webservicesapi/index.md) documentation.

---

## Full back-end API embedded in the SDK

A core strength of the extension SDK is that it embeds the entirety of the back-end REST API, generated directly from the official OpenAPI specifications.

> [!TIP]
> **Zero manual API configuration**
> : when your extension runs, the `PicteusExtension` base class automatically initializes all REST clients with the server's base URL and authentication credentials (`apiKey`). You do not need to configure HTTP headers, tokens, serialization, or base URLs manually — every back-end service is instantly accessible through typed methods and models.

Your extension can interact with any capability and resource provided by the back-end:
- search, filter, sort, and paginate through image libraries;
- download binary image blobs in various formats — `JPEG`, `PNG`, `WEBP`, `GIF`, `AVIF`, `HEIC` — with on-the-fly resizing and metadata stripping;
- ingest and store new images into repositories, preserving parent/child transformation lineages;
- extract, attach, and query structured features, tags, and vector embeddings;
- inspect and manage collections and storage repositories;
- access secure third-party credentials managed within the application via the API secret service.

For the full functional description of all available endpoints and services, see the [Web services API](../../manual/webservicesapi/index.md) documentation.

---

## High-level `ApiHelper` facade

For the most common extension operations — downloading resized images, attaching tags, captions, recipes, or embeddings, provisioning an extension repository, storing generated images with embedded application metadata, publishing health reports, and declaring AI models — prefer the extension-scoped `ApiHelper` exposed by `this.getApiHelper()` in TypeScript and `self.get_api_helper()` in Python.

`ApiHelper` automatically injects `extensionId`, deduplicates tags, skips no-op writes for empty `ensure*` arrays, serializes `GenerationRecipe` and `UiContainer` features, and — in Python — offloads every synchronous `picteus_ws_client` HTTP call through `run_in_executor` so the `asyncio` event loop never blocks.

`ApiHelper` is composed of four domain sub-helpers:

### `images` sub-helper — `ImagesApiHelper`

| Method (TypeScript) | Method (Python) | Behavior |
|:---|:---|:---|
| `images.get(imageId)` | `await images.get(image_id)` | Fetches the `Image` DTO. |
| `images.downloadBlob(imageId, options?)` | — | Downloads the image as a `Blob`. Passing `edge` defaults `width`/`height` to that edge, `resizeRender` to `Outbox`, and `stripMetadata` to `true`. |
| `images.downloadBytes(imageId, options?)` | `await images.download_bytes(image_id, ...)` | Downloads the image as a `Buffer` in TypeScript or `bytes` in Python, supporting `edge`. |
| `images.downloadBase64(imageId, options?)` | `await images.download_base64(image_id, ...)` | Downloads the image and returns `DownloadedImageBase64` with `base64` and `mimeType`. |
| `images.getTags(imageId)` | `await images.get_tags(image_id)` | Lists tags owned by this extension on the image. |
| `images.setTags(imageId, tags)` / `ensureTags(imageId, tags)` | `await images.set_tags(image_id, tags)` / `ensure_tags(image_id, tags)` | Replaces or merges deduplicated tags for this extension — `ensure*` is a no-op when empty. |
| `images.setSelfTag(imageId, isEnabled)` | `await images.set_self_tag(image_id, is_enabled)` | Sets `[extensionId]` when enabled or `[]` when disabled. |
| `images.getFeatures(imageId)` | `await images.get_features(image_id)` | Lists features owned by this extension on the image. |
| `images.setFeatures(imageId, features)` / `ensureFeatures(imageId, features)` | `await images.set_features(image_id, features)` / `ensure_features(image_id, features)` | Replaces or merges structured `ImageFeature` items for this extension. |
| `images.setCaptions(imageId, captions)` / `ensureCaptions(imageId, captions)` | `await images.set_captions(image_id, captions)` / `ensure_captions(image_id, captions)` | Writes `ImageFeatureType.Caption` string features from `{ modelTechnicalId, value }` inputs, skipping empty values. |
| `images.setRecipe(imageId, recipe, options?)` / `ensureRecipe(imageId, recipe, options?)` | `await images.set_recipe(image_id, recipe, ...)` / `ensure_recipe(image_id, recipe, ...)` | Serializes a `GenerationRecipe` JSON feature, optional ViewKit `UiContainer` UI feature, and any `extraFeatures`. |
| `images.ensureEmbeddings(imageId, embeddings)` | `await images.ensure_embeddings(image_id, embeddings)` | Upserts `ImageEmbedding` vectors for this extension. |
| `images.getMetadata(imageId)` / `getMetadataJson(imageId)` | `await images.get_metadata(image_id)` / `get_metadata_json(image_id)` | Fetches `ImageMetadata` or parses `metadata.all` into a JSON object — `undefined` or `None` when absent. |
| `images.getApplicationMetadata(imageId)` | `await images.get_application_metadata(image_id)` | Fetches the `ApplicationMetadata` embedded on the image. |

### `repositories` sub-helper — `RepositoriesApiHelper`

| Method (TypeScript) | Method (Python) | Behavior |
|:---|:---|:---|
| `repositories.get(repositoryId)` | `await repositories.get(repository_id)` | Fetches a `Repository` by ID. |
| `repositories.ensureExtensionRepository(options?)` | `await repositories.ensure_extension_repository(...)` | Ensures the extension's repository — defaulting `name` to `manifest.name` and `comment` to `The <name> repository` — and caches it in memory unless `shouldForceRefresh` / `should_force_refresh` is set. |
| `repositories.resolveSourceImageLocation(imageIdOrImage)` | `await repositories.resolve_source_image_location(image_id_or_image)` | Resolves `SourceImageLocation` — `repository`, `repositoryId`, `relativeDirectoryPath`, and `nameWithoutExtension` — for storing derived images beside a source image. |
| `repositories.storeImage(options)` | `await repositories.store_image(...)` | Stores image bytes into a repository — wrapping `recipe` or `applicationMetadataValue` into `ApplicationMetadata`, embedding `ApplicationMetadataGeneration` provenance and deriving `jobId` when `generationRequest` / `generation_request` is supplied — and optionally attaches tags, self-tag, JSON/UI recipe features, and `extraFeatures`. Errors from the back-end propagate directly without silent fallback. |

### `extension` sub-helper — `ExtensionApiHelper`

| Method (TypeScript) | Method (Python) | Behavior |
|:---|:---|:---|
| `extension.setReport(diagnostics, information?)` | `await extension.set_report(diagnostics, information=None)` | Publishes an extension health report; accepts either a plain Markdown string or an `Information` object. |
| `extension.addDiagnostics(diagnostics)` / `addDiagnostic(diagnostic)` | `await extension.add_diagnostics(diagnostics)` / `add_diagnostic(diagnostic)` | Appends keyed runtime diagnostics. |
| `extension.deleteDiagnostics(key?)` | `await extension.delete_diagnostics(key=None)` | Deletes keyed diagnostics or all execution diagnostics when `key` is omitted. |
| `extension.setAiModels(models)` | `await extension.set_ai_models(models)` | Registers declared AI models for this extension and returns the stored `ExtensionAiModel[]`. |

### `generation` sub-helper — `GenerationApiHelper`

| Method (TypeScript) | Method (Python) | Behavior |
|:---|:---|:---|
| `generation.getSlotImageIds(request, role)` | `generation.get_slot_image_ids(request, role)` | Returns image identifiers assigned to input slots matching the given `GenerationInputSlotRole`. |
| `generation.getPrimarySourceImageId(request)` | `generation.get_primary_source_image_id(request)` | Returns the first `source` slot image ID, or the first non-`mask` image ID when no `source` slot is populated. |
| `generation.resolveTargetRepositoryId(request, options?)` | `await generation.resolve_target_repository_id(request, ...)` | Resolves the output repository ID in priority order: `request.targetRepositoryId`, source image's repository when `shouldPreferSourceRepository` / `should_prefer_source_repository` is enabled, `fallbackRepositoryId` / `fallback_repository_id`, or the extension's repository via `ensureExtensionRepository`. |
| `generation.downloadSlotImages(request, role, options?)` | `await generation.download_slot_images(request, role, ...)` | Downloads all images in slots matching `role` as `DownloadedSlotImage[]`. |
| `generation.getPrompt(request)` | `generation.get_prompt(request)` | Returns the first non-empty parameter value declared with `semantics: { role: "prompt" }`, or `undefined` / `None`. |
| `generation.getAspectRatio(request)` | `generation.get_aspect_ratio(request)` | Derives a 4-decimal numeric aspect ratio from `aspectRatio`, `dimensions`, or `width`/`height` semantic parameters, returning `undefined` / `None` for non-numeric presets such as `"auto"`. |
| `generation.buildRecipe(request, options)` | `generation.build_recipe(request, ...)` | Builds a schema v2 `GenerationRecipe` populated with `software`, `jobId`, deduplicated `inputAssets`, either a `textual` or `instructions` prompt, and an automatically derived `aspectRatio` when not explicitly provided. |
| `GenerationApiHelper.orderParameterProperties(properties, required?)` | `GenerationApiHelper.order_parameter_properties(properties, required=())` | Static helper that orders JSON Schema properties with mandatory `prompt`-role parameters first, followed by other required parameters, then optional parameters, returning aligned `properties` and `required`. |
| `GenerationApiHelper.createParametersSchema(properties, required?)` | `GenerationApiHelper.create_parameters_schema(properties, required=())` | Static helper that builds an ordered Draft-07 `object` JSON Schema using `orderParameterProperties` / `order_parameter_properties`. |
| `GenerationApiHelper.withPromptParameter(parameters, promptOptions)` | `GenerationApiHelper.with_prompt_parameter(parameters, ...)` | Static helper that injects a `prompt`-role string parameter — adding `minLength: 1` when required — and reorders `properties` and `required` consistently. |
| `GenerationApiHelper.pollUntil(check, options?)` | `await GenerationApiHelper.poll_until(check, ...)` | Static helper that polls an async check with exponential backoff — 1.5x up to `maximumIntervalMilliseconds` — and respects timeouts and `signal` / `cancel_event`, throwing `GenerationError` with `Timeout` or `Cancelled`. |

---

## Available raw OpenAPI clients and capabilities

When you need an endpoint that is not wrapped by `ApiHelper` — such as complex image search queries, collections, API secrets, image attachments, or Chrome extension installation — `PicteusExtension` continues to expose preconfigured getters for all back-end OpenAPI clients:

| API getter (TypeScript) | API getter (Python) | Capabilities & scope |
|:---|:---|:---|
| `this.getImageApi()` | `self.get_image_api()` | **Images**: query image metadata, search with complex filters and pagination, download image binary blobs — with resizing and formatting options —, update or delete tags, and set custom extracted features. |
| `this.getRepositoryApi()` | `self.get_repository_api()` | **Repositories**: list registered image repositories and store newly created or processed image blobs into specific repositories with optional parent image linkage. |
| `this.getCollectionApi()` | `self.get_collection_api()` | **Collections**: query, create, inspect, and organize user collections of images. |
| `this.getExtensionApi()` | `self.get_extension_api()` | **Extensions**: manage extension-related state and query user settings stored on the server. |
| `this.getGenerationApi()` | `self.get_generation_api()` | **Generations**: inspect generation jobs or submit/report asynchronous job status directly when not using the SDK generation hooks. |
| `this.getApiSecretApi()` | `self.get_api_secret_api()` | **API secrets**: securely retrieve encrypted API keys and external access tokens configured in the UI. |
| `this.getImageAttachmentApi()` | `self.get_image_attachment_api()` | **Attachments**: upload, download, and manage arbitrary binary attachment files associated with images. |
| `this.getMiscellaneousApi()` | `self.get_miscellaneous_api()` | **System & diagnostics**: query system health, runtime parameters, and server utility endpoints. |

---

## API usage examples — TypeScript and Python

### 1. Searching images and querying metadata

````carousel
```typescript
// TypeScript example: searching recent images
const summaries = await this.getImageApi().imageSearchSummaries({
  searchParameters: {
    filter: {
      sorting: { property: "importDate", isAscending: false }
    },
    range: { take: 10, skip: 0 }
  }
});

for (const summary of summaries.items)
{
  this.logger.info(`Found image ${summary.id} with title '${summary.name}'`);
}
```
<!-- slide -->
```python
# Python example: searching recent images
from picteus_ws_client import SearchParameters, SearchFilter, SearchSorting, SearchSortingProperty, SearchRange

summaries = self.get_image_api().image_search_summaries(
    search_parameters=SearchParameters(
        filter=SearchFilter(
            sorting=SearchSorting(property=SearchSortingProperty.IMPORTDATE, isAscending=False)
        ),
        range=SearchRange(take=10, skip=0)
    )
)

for summary in summaries.items:
    self.logger.info(f"Found image {summary.id} with title '{summary.name}'")
```
````

### 2. Downloading, resizing, and ingesting transformed images with `ApiHelper`

````carousel
```typescript
// TypeScript example: downloading, resizing, and storing a derived image
import { ImageFormat } from "@picteus/extension-sdk";

const apiHelper = this.getApiHelper();

// 1. Download image bytes resized within a 1024px bounding box (Outbox, metadata stripped)
const imageBytes: Buffer = await apiHelper.images.downloadBytes(sourceImageId, {
  format: ImageFormat.Jpeg,
  edge: 1_024
});

// 2. Store the derived image into the repository with lineage and self-tag
const newImage = await apiHelper.repositories.storeImage({
  repositoryId,
  parentId: sourceImageId,
  bytes: imageBytes,
  withSelfTag: true
});

this.logger.info(`Stored new converted image with ID: ${newImage.id}`);
```
<!-- slide -->
```python
# Python example: downloading, resizing, and storing a derived image
from picteus_ws_client import ImageFormat

api_helper = self.get_api_helper()

# 1. Download image bytes resized within a 1024px bounding box (Outbox, metadata stripped)
image_bytes: bytes = await api_helper.images.download_bytes(
    source_image_id,
    format=ImageFormat.JPEG,
    edge=1024
)

# 2. Store the derived image into the repository with lineage and self-tag
new_image = await api_helper.repositories.store_image(
    repository_id=repository_id,
    parent_id=source_image_id,
    bytes_data=image_bytes,
    with_self_tag=True
)

self.logger.info(f"Stored new converted image with ID: {new_image.id}")
```
````

### 3. Setting tags, captions, and structured features with `ApiHelper`

````carousel
```typescript
// TypeScript example: updating tags, captions, and structured features
import { ImageFeatureType, ImageFeatureFormat } from "@picteus/extension-sdk";

const imagesHelper = this.getApiHelper().images;

// Attach deduplicated tags to an image
await imagesHelper.setTags(imageId, [ "nature", "landscape", "sunset" ]);

// Attach caption features produced by AI models
await imagesHelper.ensureCaptions(imageId, [
  { modelTechnicalId: "vision-model", value: "A golden sunset over mountain peaks." }
]);

// Attach custom structured features
await imagesHelper.setFeatures(imageId, [
  {
    type: ImageFeatureType.Other,
    format: ImageFeatureFormat.String,
    name: "dominantColor",
    value: "#FF5733"
  }
]);
```
<!-- slide -->
```python
# Python example: updating tags, captions, and structured features
from picteus_ws_client import ImageFeature, ImageFeatureType, ImageFeatureFormat, ImageFeatureValue

images_helper = self.get_api_helper().images

# Attach deduplicated tags to an image
await images_helper.set_tags(image_id, ["nature", "landscape", "sunset"])

# Attach caption features produced by AI models
await images_helper.ensure_captions(
    image_id,
    [{"modelTechnicalId": "vision-model", "value": "A golden sunset over mountain peaks."}]
)

# Attach custom structured features
await images_helper.set_features(
    image_id,
    [
        ImageFeature(
            type=ImageFeatureType.OTHER,
            format=ImageFeatureFormat.STRING,
            name="dominantColor",
            value=ImageFeatureValue("#FF5733")
        )
    ]
)
```
````

### 4. Publishing health reports and declaring AI models with `ApiHelper`

````carousel
```typescript
// TypeScript example: reporting health and declaring dynamic AI models
import { AiModelModality } from "@picteus/extension-sdk";

const extensionHelper = this.getApiHelper().extension;

// Publish a clean health report from onAssess
await extensionHelper.setReport([], "Connected to the **Provider** API.");

// Discover and register AI models from onDeclareAiModels (errors propagate synchronously to the caller)
const remoteModels = await client.listModels();
await extensionHelper.setAiModels(
  remoteModels.map((model) => ({
    technicalId: model.id,
    name: model.name,
    modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
  }))
);
```
<!-- slide -->
```python
# Python example: reporting health and declaring dynamic AI models
from picteus_ws_client import AiModel, AiModelModality

extension_helper = self.get_api_helper().extension

# Publish a clean health report from on_assess
await extension_helper.set_report([], "Connected to the **Provider** API.")

# Discover and register AI models from on_declare_ai_models (errors propagate synchronously to the caller)
remote_models = await client.list_models()
await extension_helper.set_ai_models([
    AiModel(
        technicalId=model.id,
        name=model.name,
        modalities=[AiModelModality.IMAGE_DOT_CAPTIONS, AiModelModality.IMAGE_DOT_ELIGIBLE_TAGS]
    )
    for model in remote_models
])
```
````

### 5. Handling an image generation request with `ApiHelper`

````carousel
```typescript
// TypeScript example: synchronous image generation handler using ApiHelper.generation
import {
  Communicator,
  GenerationInputSlotRole,
  ImageGenerationContext,
  ImageGenerationRequest,
  ImageGenerationResult
} from "@picteus/extension-sdk";

protected async onGenerateImage(
  _communicator: Communicator,
  request: ImageGenerationRequest,
  context: ImageGenerationContext
): Promise<ImageGenerationResult>
{
  const apiHelper = this.getApiHelper();
  const sourceImages = await apiHelper.generation.downloadSlotImages(request, GenerationInputSlotRole.Source);
  const targetRepositoryId = await apiHelper.generation.resolveTargetRepositoryId(request, {
    shouldPreferSourceRepository: true
  });

  await context.reportProgress({ percentage: 25, message: "Generating image" });
  const generatedBytes: Buffer = await providerClient.generate({
    prompt: apiHelper.generation.getPrompt(request),
    sourceBytes: sourceImages[0]?.bytes,
    signal: context.signal
  });

  const recipe = apiHelper.generation.buildRecipe(request, {
    modelTags: [ request.aiModel.technicalId ]
  });
  const storedImage = await apiHelper.repositories.storeImage({
    repositoryId: targetRepositoryId,
    parentId: apiHelper.generation.getPrimarySourceImageId(request),
    bytes: generatedBytes,
    generationRequest: request,
    recipe,
    withSelfTag: true
  });

  return { outputImageIds: [ storedImage.id ] };
}
```
<!-- slide -->
```python
# Python example: synchronous image generation handler using ApiHelper.generation
from picteus_extension_sdk import (
    Communicator,
    ImageGenerationContext,
    ImageGenerationRequest,
    ImageGenerationResult
)
from picteus_ws_client import GenerationInputSlotRole

async def on_generate_image(
    self,
    communicator: Communicator,
    request: ImageGenerationRequest,
    context: ImageGenerationContext
) -> ImageGenerationResult:
    api_helper = self.get_api_helper()
    source_images = await api_helper.generation.download_slot_images(request, GenerationInputSlotRole.SOURCE)
    target_repository_id = await api_helper.generation.resolve_target_repository_id(
        request,
        should_prefer_source_repository=True
    )

    await context.report_progress(percentage=25, message="Generating image")
    generated_bytes: bytes = await provider_client.generate(
        prompt=api_helper.generation.get_prompt(request),
        source_bytes=source_images[0].bytes_data if source_images else None,
        cancel_event=context.cancel_event
    )

    recipe = api_helper.generation.build_recipe(
        request,
        model_tags=[request["aiModel"].technicalId]
    )
    stored_image = await api_helper.repositories.store_image(
        repository_id=target_repository_id,
        parent_id=api_helper.generation.get_primary_source_image_id(request),
        bytes_data=generated_bytes,
        generation_request=request,
        recipe=recipe,
        with_self_tag=True
    )

    return {"outputImageIds": [stored_image.id]}
```
````
