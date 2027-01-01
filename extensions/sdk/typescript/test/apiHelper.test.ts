import { Buffer } from "node:buffer";
import * as Timers from "node:timers";
import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";

import {
  type AiModelImageGenerationSpecificationParameters,
  type ApplicationMetadata,
  AssetKind,
  type BooleanElement,
  type DimensionsElement,
  FileNameCollisionStrategy,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  type GenerationRecipe,
  GenerationRecipeVersion,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  type ImageGenerationRequest,
  ImageResizeRender,
  type NumberBoundedMeterElement,
  numberMeter,
  type NumberUnboundedElement,
  PromptKind,
  Software,
  string,
  type StringElement,
  type SurfaceElement,
  type TableElement,
  type UiContainer,
  type UiElement
} from "../dist/index.js";
import {
  createMockApiHelperContext,
  createSampleAiModel,
  createSampleGenerationRequest,
  createSampleImage,
  createSampleRepository,
  CUSTOM_HEIGHT,
  CUSTOM_WIDTH,
  DEFAULT_EDGE_SIZE,
  EXTENSION_DISPLAY_NAME,
  EXTENSION_IDENTIFIER,
  EXTENSION_REPOSITORY_IDENTIFIER,
  FALLBACK_REPOSITORY_IDENTIFIER,
  GENERATED_IMAGE_IDENTIFIER,
  IMAGE_IDENTIFIER,
  JOB_IDENTIFIER,
  MASK_IMAGE_IDENTIFIER,
  MODEL_TAGS,
  MODEL_TECHNICAL_IDENTIFIER,
  PROVIDER_JOB_IDENTIFIER,
  REPOSITORY_IDENTIFIER,
  SAMPLE_IMAGE_BASENAME,
  SAMPLE_IMAGE_BYTES,
  SAMPLE_INCEPTION_DATE,
  SAMPLE_POLL_INTERVAL_MILLISECONDS,
  SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
  SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS,
  SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS,
  SAMPLE_POLL_TIMEOUT_MILLISECONDS,
  SAMPLE_PROMPT,
  SAMPLE_RELATIVE_DIRECTORY,
  SAMPLE_SEED,
  SAMPLE_STEP_COUNT,
  SECOND_IMAGE_IDENTIFIER,
  SECOND_MODEL_TECHNICAL_IDENTIFIER,
  TARGET_REPOSITORY_IDENTIFIER
} from "./testHelpers.js";


describe("ImagesApiHelper", () =>
{

  it("downloads bytes with and without edge and resolves base64 MIME types", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();

    const requestedFormat = ImageFormat.Jpeg;
    const bytesWithEdge = await context.helper.images.downloadBytes(IMAGE_IDENTIFIER, {
      edge: DEFAULT_EDGE_SIZE,
      format: requestedFormat
    });
    assert.deepEqual(Array.from(bytesWithEdge), SAMPLE_IMAGE_BYTES);
    assert.deepEqual(context.calls[0], {
      method: "imageDownload",
      arguments:
        {
          id: IMAGE_IDENTIFIER,
          format: requestedFormat,
          width: DEFAULT_EDGE_SIZE,
          height: DEFAULT_EDGE_SIZE,
          resizeRender: ImageResizeRender.Outbox,
          stripMetadata: true
        }
    });

    const bytesWithoutEdge = await context.helper.images.downloadBytes(IMAGE_IDENTIFIER, {
      width: CUSTOM_WIDTH,
      height: CUSTOM_HEIGHT
    });
    assert.deepEqual(Array.from(bytesWithoutEdge), SAMPLE_IMAGE_BYTES);
    assert.deepEqual(context.calls[1], {
      method: "imageDownload",
      arguments:
        {
          id: IMAGE_IDENTIFIER,
          format: undefined,
          width: CUSTOM_WIDTH,
          height: CUSTOM_HEIGHT,
          resizeRender: undefined,
          stripMetadata: undefined
        }
    });

    const downloadedWithFormat = await context.helper.images.downloadBase64(IMAGE_IDENTIFIER, {
      format: ImageFormat.Webp
    });
    assert.equal(downloadedWithFormat.mimeType, "image/webp");
    assert.equal(downloadedWithFormat.base64, Buffer.from(SAMPLE_IMAGE_BYTES).toString("base64"));

    const downloadedFromBlobType = await context.helper.images.downloadBase64(IMAGE_IDENTIFIER);
    assert.equal(downloadedFromBlobType.mimeType, "image/png");

    context.setDownloadedBlob(new Blob([ new Uint8Array([ 5, 6 ]) ]));
    const downloadedWithFallbackMime = await context.helper.images.downloadBase64(IMAGE_IDENTIFIER);
    assert.equal(downloadedWithFallbackMime.mimeType, "application/octet-stream");
  });

  it("deduplicates tags, guards empty writes, builds caption/recipe features, and parses metadata", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();

    const firstTag = "nature";
    const secondTag = "sunset";
    const ensuredTag = "tag-a";
    await context.helper.images.setTags(IMAGE_IDENTIFIER, [ firstTag, secondTag, firstTag ]);
    await context.helper.images.ensureTags(IMAGE_IDENTIFIER, []);
    await context.helper.images.ensureTags(IMAGE_IDENTIFIER, [ ensuredTag, ensuredTag ]);
    await context.helper.images.setSelfTag(IMAGE_IDENTIFIER, true);
    await context.helper.images.setSelfTag(IMAGE_IDENTIFIER, false);

    assert.deepEqual(context.calls.map(call => call.method), [
      "imageSetTags",
      "imageEnsureTags",
      "imageSetTags",
      "imageSetTags"
    ]);
    assert.deepEqual((context.calls[0].arguments as { requestBody: string[] }).requestBody, [ firstTag, secondTag ]);
    assert.deepEqual((context.calls[1].arguments as { requestBody: string[] }).requestBody, [ ensuredTag ]);
    assert.deepEqual((context.calls[2].arguments as { requestBody: string[] }).requestBody, [ EXTENSION_IDENTIFIER ]);
    assert.deepEqual((context.calls[3].arguments as { requestBody: string[] }).requestBody, []);

    context.calls.length = 0;
    await context.helper.images.ensureFeatures(IMAGE_IDENTIFIER, []);
    await context.helper.images.setCaptions(IMAGE_IDENTIFIER, [
      { modelTechnicalId: MODEL_TECHNICAL_IDENTIFIER, value: "A sunset" },
      { modelTechnicalId: SECOND_MODEL_TECHNICAL_IDENTIFIER, value: "" }
    ]);
    await context.helper.images.ensureCaptions(IMAGE_IDENTIFIER, [
      { modelTechnicalId: MODEL_TECHNICAL_IDENTIFIER, value: "" }
    ]);

    const sampleRecipe: GenerationRecipe =
      {
        schemaVersion: GenerationRecipeVersion.NUMBER_2,
        software: Software.Picteus,
        id: JOB_IDENTIFIER,
        inceptionDate: SAMPLE_INCEPTION_DATE,
        modelTags: MODEL_TAGS,
        prompt: { kind: PromptKind.Textual, text: SAMPLE_PROMPT }
      };
    const uiContainer: UiContainer = { schemaVersion: "1.0", elements: [] };
    await context.helper.images.setRecipe(IMAGE_IDENTIFIER, sampleRecipe, { uiContainer });
    await context.helper.images.ensureRecipe(IMAGE_IDENTIFIER, sampleRecipe, {
      extraFeatures: [ {
        type: ImageFeatureType.Identity,
        format: ImageFeatureFormat.String,
        name: "trace",
        value: "abc"
      } ]
    });

    await context.helper.images.ensureEmbeddings(IMAGE_IDENTIFIER, []);
    await context.helper.images.ensureEmbeddings(IMAGE_IDENTIFIER, [ { id: "clip-1", values: [ 0.1, 0.2 ] } ]);

    assert.deepEqual(context.calls.map(call => call.method), [
      "imageSetFeatures",
      "imageSetFeatures",
      "imageEnsureFeatures",
      "imageEnsureEmbeddings"
    ]);
    const setCaptionFeatures = (context.calls[0].arguments as {
      imageFeature: Array<{ name: string; value: string }>
    }).imageFeature;
    assert.equal(setCaptionFeatures.length, 1);
    assert.equal(setCaptionFeatures[0].name, MODEL_TECHNICAL_IDENTIFIER);

    const setRecipeFeatures = (context.calls[1].arguments as {
      imageFeature: Array<{ format: ImageFeatureFormat }>
    }).imageFeature;
    assert.deepEqual(setRecipeFeatures.map(feature => feature.format), [ ImageFeatureFormat.Json, ImageFeatureFormat.Ui ]);

    const ensureRecipeFeatures = (context.calls[2].arguments as {
      imageFeature: Array<{ type: ImageFeatureType }>
    }).imageFeature;
    assert.deepEqual(ensureRecipeFeatures.map(feature => feature.type), [ ImageFeatureType.Recipe, ImageFeatureType.Identity ]);

    const parsedMetadata = await context.helper.images.getMetadataJson(IMAGE_IDENTIFIER);
    assert.deepEqual(parsedMetadata, { software: "Picteus", seed: SAMPLE_SEED });

    context.setImageMetadata({ all: undefined } as never);
    assert.equal(await context.helper.images.getMetadataJson(IMAGE_IDENTIFIER), undefined);

    context.setImageMetadata({ all: "{invalid-json" } as never);
    await assert.rejects(() => context.helper.images.getMetadataJson(IMAGE_IDENTIFIER), SyntaxError);
  });

});

describe("RepositoriesApiHelper", () =>
{

  it("caches ensureExtensionRepository until force-refreshed", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();

    const firstRepository = await context.helper.repositories.ensureExtensionRepository();
    const cachedRepository = await context.helper.repositories.ensureExtensionRepository();
    assert.equal(firstRepository.id, EXTENSION_REPOSITORY_IDENTIFIER);
    assert.equal(cachedRepository, firstRepository);

    const ensureCallsBeforeRefresh = context.calls.filter(call => call.method === "repositoryEnsure");
    assert.equal(ensureCallsBeforeRefresh.length, 1);
    assert.deepEqual(ensureCallsBeforeRefresh[0].arguments, {
      extensionId: EXTENSION_IDENTIFIER,
      name: EXTENSION_DISPLAY_NAME,
      comment: `The ${EXTENSION_DISPLAY_NAME} repository`
    });

    const customName = "Custom Name";
    const customComment = "Custom comment";
    await context.helper.repositories.ensureExtensionRepository({
      name: customName,
      comment: customComment,
      shouldForceRefresh: true
    });
    const ensureCallsAfterRefresh = context.calls.filter(call => call.method === "repositoryEnsure");
    assert.equal(ensureCallsAfterRefresh.length, 2);
    assert.deepEqual(ensureCallsAfterRefresh[1].arguments, {
      extensionId: EXTENSION_IDENTIFIER,
      name: customName,
      comment: customComment
    });
  });

  it("resolves source image locations for nested, root, Windows, and external URLs", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();

    const nestedLocation = await context.helper.repositories.resolveSourceImageLocation(IMAGE_IDENTIFIER);
    assert.equal(nestedLocation.repositoryId, REPOSITORY_IDENTIFIER);
    assert.equal(nestedLocation.relativeDirectoryPath, SAMPLE_RELATIVE_DIRECTORY);
    assert.equal(nestedLocation.nameWithoutExtension, SAMPLE_IMAGE_BASENAME);

    const rootBasename = "root-photo";
    const rootFilename = `${rootBasename}.jpeg`;
    const rootLocation = await context.helper.repositories.resolveSourceImageLocation(
      createSampleImage({ url: `file:///photos/${rootFilename}`, name: rootFilename })
    );
    assert.equal(rootLocation.relativeDirectoryPath, undefined);
    assert.equal(rootLocation.nameWithoutExtension, rootBasename);

    const windowsDirectory = "2026/winter";
    context.setRepositoryRecord(createSampleRepository({ url: "C:\\photos\\" }));
    const windowsLocation = await context.helper.repositories.resolveSourceImageLocation(
      createSampleImage({ url: `C:\\photos\\${windowsDirectory.replaceAll("/", "\\")}\\snow.png`, name: "snow.png" })
    );
    assert.equal(windowsLocation.relativeDirectoryPath, windowsDirectory);

    const outsideLocation = await context.helper.repositories.resolveSourceImageLocation(
      createSampleImage({ url: "file:///other-drive/snow.png", name: "snow.png" })
    );
    assert.equal(outsideLocation.relativeDirectoryPath, undefined);
  });

  it("stores images with recipe, identity features, custom application metadata, or without recipe", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();
    const recipe: GenerationRecipe =
      {
        schemaVersion: GenerationRecipeVersion.NUMBER_2,
        software: Software.Picteus,
        id: JOB_IDENTIFIER,
        inceptionDate: SAMPLE_INCEPTION_DATE,
        modelTags: MODEL_TAGS,
        prompt: { kind: PromptKind.Textual, text: SAMPLE_PROMPT }
      };

    const extraTag = "ai-generated";
    const extraFeatureName = "note";
    const storedImage = await context.helper.repositories.storeImage({
      repositoryId: REPOSITORY_IDENTIFIER,
      bytes: Buffer.from([ 9, 8, 7 ]),
      nameWithoutExtension: "generated-sunset",
      relativeDirectoryPath: SAMPLE_RELATIVE_DIRECTORY,
      collisionStrategy: FileNameCollisionStrategy.Fail,
      parentId: IMAGE_IDENTIFIER,
      generationRequest: createSampleGenerationRequest({ inputSlots: [] }),
      providerJobId: PROVIDER_JOB_IDENTIFIER,
      recipe,
      withSelfTag: true,
      tags: [ extraTag ],
      uiContainer: { schemaVersion: "1.0", elements: [] },
      extraFeatures:
        [
          { type: ImageFeatureType.Caption, format: ImageFeatureFormat.String, name: extraFeatureName, value: "sample" }
        ]
    });

    assert.equal(storedImage.id, GENERATED_IMAGE_IDENTIFIER);
    assert.deepEqual(context.calls.map(call => call.method), [
      "repositoryStoreImage",
      "imageEnsureTags",
      "imageEnsureFeatures"
    ]);
    const storeArguments = context.calls[0].arguments as {
      applicationMetadata: string;
      relativeDirectoryPath: string;
      collisionStrategy?: FileNameCollisionStrategy;
    };
    assert.equal(storeArguments.relativeDirectoryPath, SAMPLE_RELATIVE_DIRECTORY);
    assert.equal(storeArguments.collisionStrategy, FileNameCollisionStrategy.Fail);
    const parsedApplicationMetadata = JSON.parse(storeArguments.applicationMetadata) as {
      items: Array<{ extensionId: string; value: GenerationRecipe }>
    };
    assert.equal(parsedApplicationMetadata.items[0].extensionId, EXTENSION_IDENTIFIER);
    assert.equal(parsedApplicationMetadata.items[0].value.id, JOB_IDENTIFIER);

    assert.deepEqual((context.calls[1].arguments as {
      requestBody: string[]
    }).requestBody, [ EXTENSION_IDENTIFIER, extraTag ]);
    const writtenFeatures = (context.calls[2].arguments as {
      imageFeature: Array<{ type: ImageFeatureType; format: ImageFeatureFormat; name?: string; value: string }>
    }).imageFeature;
    assert.deepEqual(writtenFeatures.map(feature => ({
      type: feature.type,
      format: feature.format,
      name: feature.name
    })), [
      { type: ImageFeatureType.Recipe, format: ImageFeatureFormat.Json, name: undefined },
      { type: ImageFeatureType.Recipe, format: ImageFeatureFormat.Ui, name: undefined },
      { type: ImageFeatureType.Identity, format: ImageFeatureFormat.String, name: "jobId" },
      { type: ImageFeatureType.Identity, format: ImageFeatureFormat.String, name: "providerJobId" },
      { type: ImageFeatureType.Caption, format: ImageFeatureFormat.String, name: extraFeatureName }
    ]);
    assert.equal(writtenFeatures[2].value, JOB_IDENTIFIER);
    assert.equal(writtenFeatures[3].value, PROVIDER_JOB_IDENTIFIER);

    // Stores without recipe but with "providerJobId" and custom "applicationMetadataValue"
    context.calls.length = 0;
    const customMetadataPayload = { customFlag: true };
    await context.helper.repositories.storeImage({
      repositoryId: REPOSITORY_IDENTIFIER,
      bytes: new Uint8Array([ 1, 2 ]),
      providerJobId: PROVIDER_JOB_IDENTIFIER,
      applicationMetadataValue: customMetadataPayload
    });
    assert.deepEqual(context.calls.map(call => call.method), [
      "repositoryStoreImage",
      "imageEnsureFeatures"
    ]);
    const customMetadata = JSON.parse((context.calls[0].arguments as {
      applicationMetadata: string
    }).applicationMetadata) as { items: Array<{ value: Record<string, unknown> }> };
    assert.deepEqual(customMetadata.items[0].value, customMetadataPayload);
    const identityOnlyFeatures = (context.calls[1].arguments as {
      imageFeature: Array<{ name?: string; value: string }>
    }).imageFeature;
    assert.equal(identityOnlyFeatures.length, 1);
    assert.equal(identityOnlyFeatures[0].name, "providerJobId");

    // Stores minimal image with neither recipe nor identity features
    context.calls.length = 0;
    await context.helper.repositories.storeImage({
      repositoryId: REPOSITORY_IDENTIFIER,
      bytes: new Blob([ new Uint8Array([ 3, 4 ]) ])
    });
    assert.deepEqual(context.calls.map(call => call.method), [ "repositoryStoreImage" ]);
    assert.equal((context.calls[0].arguments as { applicationMetadata?: string }).applicationMetadata, undefined);
  });

  it("embeds generation provenance and jobId from generationRequest when storing an image", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();
    const requestWithSlots = createSampleGenerationRequest({
      inputSlots:
        [
          { slotId: "source", assets: [ { kind: AssetKind.Image, id: IMAGE_IDENTIFIER } ] },
          { slotId: "reference", assets: [] }
        ]
    });
    const recipe: GenerationRecipe = context.helper.generation.buildRecipe(requestWithSlots, {
      modelTags: MODEL_TAGS,
      inceptionDate: SAMPLE_INCEPTION_DATE
    });

    await context.helper.repositories.storeImage({
      repositoryId: REPOSITORY_IDENTIFIER,
      bytes: Buffer.from([ 1, 2, 3 ]),
      generationRequest: requestWithSlots,
      recipe
    });

    const parsedMetadata = JSON.parse((context.calls[0].arguments as {
      applicationMetadata: string
    }).applicationMetadata) as ApplicationMetadata;
    assert.deepEqual(parsedMetadata.items[0].generation, {
      aiModelTechnicalId: MODEL_TECHNICAL_IDENTIFIER,
      inputSlots: [ { slotId: "source", assets: [ { kind: AssetKind.Image, id: IMAGE_IDENTIFIER } ] } ]
    });
    const writtenFeatures = (context.calls[1].arguments as {
      imageFeature: Array<{ type: ImageFeatureType; name?: string; value: string }>
    }).imageFeature;
    assert.equal(writtenFeatures.some(feature => feature.type === ImageFeatureType.Identity && feature.name === "jobId" && feature.value === JOB_IDENTIFIER), true);

    // Omits "inputSlots" when "generationRequest" has no populated input slots
    context.calls.length = 0;
    const requestWithoutSlots = createSampleGenerationRequest({ inputSlots: [] });
    await context.helper.repositories.storeImage({
      repositoryId: REPOSITORY_IDENTIFIER,
      bytes: Buffer.from([ 4, 5 ]),
      generationRequest: requestWithoutSlots,
      recipe
    });
    const metadataWithoutSlots = JSON.parse((context.calls[0].arguments as {
      applicationMetadata: string
    }).applicationMetadata) as ApplicationMetadata;
    assert.deepEqual(metadataWithoutSlots.items[0].generation, {
      aiModelTechnicalId: MODEL_TECHNICAL_IDENTIFIER
    });
  });

});

describe("ExtensionApiHelper", () =>
{

  it("normalizes reports, guards empty diagnostics, and sets AI models", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();

    const readyMessage = "Ready";
    await context.helper.extension.setReport([], readyMessage);
    await context.helper.extension.setReport([], { content: "Detailed info" });
    await context.helper.extension.setReport([]);
    await context.helper.extension.addDiagnostics([]);

    assert.deepEqual(context.calls.map(call => call.method), [
      "extensionSetReport",
      "extensionSetReport",
      "extensionSetReport"
    ]);
    assert.deepEqual((context.calls[0].arguments as { report: unknown }).report, {
      information: { content: readyMessage },
      diagnostics: []
    });
    assert.deepEqual((context.calls[2].arguments as { report: unknown }).report, {
      diagnostics: []
    });

    context.calls.length = 0;
    const sampleModels = [ createSampleAiModel() ];
    const storedModels = await context.helper.extension.setAiModels(sampleModels);
    assert.equal(storedModels.length, 1);
    assert.deepEqual(context.calls.map(call => call.method), [ "extensionSetAiModels" ]);
  });

});

describe("GenerationApiHelper", () =>
{

  it("resolves slot image IDs, primary source image, target repository, and slot downloads", async (): Promise<void> =>
  {
    const context = createMockApiHelperContext();
    const request = createSampleGenerationRequest({
      inputSlots:
        [
          {
            slotId: "source",
            assets:
              [
                { kind: AssetKind.Image, id: IMAGE_IDENTIFIER },
                { kind: "video" as AssetKind, id: "ignored-video-asset" }
              ]
          },
          {
            slotId: "reference",
            assets: [ { kind: AssetKind.Image, id: SECOND_IMAGE_IDENTIFIER } ]
          },
          {
            slotId: "mask",
            assets: [ { kind: AssetKind.Image, id: MASK_IMAGE_IDENTIFIER } ]
          }
        ]
    });

    assert.deepEqual(context.helper.generation.getSlotImageIds(request, GenerationInputSlotRole.Source), [ IMAGE_IDENTIFIER ]);
    assert.deepEqual(context.helper.generation.getSlotImageIds(request, GenerationInputSlotRole.Reference), [ SECOND_IMAGE_IDENTIFIER ]);
    assert.deepEqual(context.helper.generation.getSlotImageIds(request, GenerationInputSlotRole.Mask), [ MASK_IMAGE_IDENTIFIER ]);
    assert.deepEqual(context.helper.generation.getSlotImageIds(request, GenerationInputSlotRole.Style), []);
    assert.equal(context.helper.generation.getPrimarySourceImageId(request), IMAGE_IDENTIFIER);

    // Falls back to non-mask slot when source slot is absent
    const referenceOnlyRequest = createSampleGenerationRequest({
      inputSlots:
        [
          { slotId: "mask", assets: [ { kind: AssetKind.Image, id: MASK_IMAGE_IDENTIFIER } ] },
          { slotId: "reference", assets: [ { kind: AssetKind.Image, id: SECOND_IMAGE_IDENTIFIER } ] }
        ]
    });
    assert.equal(context.helper.generation.getPrimarySourceImageId(referenceOnlyRequest), SECOND_IMAGE_IDENTIFIER);

    // Returns undefined when only mask slot is present
    const maskOnlyRequest = createSampleGenerationRequest({
      inputSlots: [ { slotId: "mask", assets: [ { kind: AssetKind.Image, id: MASK_IMAGE_IDENTIFIER } ] } ]
    });
    assert.equal(context.helper.generation.getPrimarySourceImageId(maskOnlyRequest), undefined);

    assert.equal(
      await context.helper.generation.resolveTargetRepositoryId({
        ...request,
        targetRepositoryId: TARGET_REPOSITORY_IDENTIFIER
      }),
      TARGET_REPOSITORY_IDENTIFIER
    );
    assert.equal(
      await context.helper.generation.resolveTargetRepositoryId(request, { shouldPreferSourceRepository: true }),
      REPOSITORY_IDENTIFIER
    );
    assert.equal(
      await context.helper.generation.resolveTargetRepositoryId(request, { fallbackRepositoryId: FALLBACK_REPOSITORY_IDENTIFIER }),
      FALLBACK_REPOSITORY_IDENTIFIER
    );
    assert.equal(
      await context.helper.generation.resolveTargetRepositoryId(request),
      EXTENSION_REPOSITORY_IDENTIFIER
    );

    const downloaded = await context.helper.generation.downloadSlotImages(request, GenerationInputSlotRole.Source, {
      format: ImageFormat.Png
    });
    assert.equal(downloaded.length, 1);
    assert.equal(downloaded[0].imageId, IMAGE_IDENTIFIER);
    assert.deepEqual(Array.from(downloaded[0].bytes), SAMPLE_IMAGE_BYTES);
  });

  it("builds textual and instructions recipes and deduplicates input assets", (): void =>
  {
    const context = createMockApiHelperContext();
    const requestWithDuplicateAssets = createSampleGenerationRequest({
      inputSlots:
        [
          { slotId: "source", assets: [ { kind: AssetKind.Image, id: IMAGE_IDENTIFIER } ] },
          {
            slotId: "reference",
            assets:
              [
                { kind: AssetKind.Image, id: IMAGE_IDENTIFIER },
                { kind: AssetKind.Image, id: SECOND_IMAGE_IDENTIFIER }
              ]
          }
        ]
    });

    const textualRecipe = context.helper.generation.buildRecipe(requestWithDuplicateAssets, {
      modelTags: MODEL_TAGS,
      inceptionDate: SAMPLE_INCEPTION_DATE
    });
    assert.equal(textualRecipe.schemaVersion, GenerationRecipeVersion.NUMBER_2);
    assert.equal(textualRecipe.software, Software.Picteus);
    assert.equal(textualRecipe.id, JOB_IDENTIFIER);
    assert.equal(textualRecipe.inceptionDate, SAMPLE_INCEPTION_DATE);
    assert.deepEqual(textualRecipe.inputAssets, [ IMAGE_IDENTIFIER, SECOND_IMAGE_IDENTIFIER ]);
    assert.deepEqual(textualRecipe.prompt, { kind: PromptKind.Textual, text: SAMPLE_PROMPT });

    // Builds InstructionsPrompt with prompt preserved when shouldUseInstructionsPrompt is true
    const extraInstructions = { quality: "high" };
    const forcedInstructionsRecipe = context.helper.generation.buildRecipe(requestWithDuplicateAssets, {
      modelTags: MODEL_TAGS,
      shouldUseInstructionsPrompt: true,
      extraInstructions
    });
    assert.equal(typeof forcedInstructionsRecipe.inceptionDate, "number");
    assert.deepEqual(forcedInstructionsRecipe.prompt, {
      kind: PromptKind.Instructions,
      value: { prompt: SAMPLE_PROMPT, steps: SAMPLE_STEP_COUNT, ...extraInstructions }
    });

    // Builds InstructionsPrompt when prompt is omitted
    const promptlessRecipe = context.helper.generation.buildRecipe(
      createSampleGenerationRequest({ parameters: { steps: SAMPLE_STEP_COUNT }, inputSlots: [] }),
      { modelTags: MODEL_TAGS, inceptionDate: SAMPLE_INCEPTION_DATE }
    );
    assert.equal(promptlessRecipe.inputAssets, undefined);
    assert.deepEqual(promptlessRecipe.prompt, {
      kind: PromptKind.Instructions,
      value: { steps: SAMPLE_STEP_COUNT }
    });
    assert.equal(context.helper.generation.getPrompt(requestWithDuplicateAssets), SAMPLE_PROMPT);
    assert.equal(
      context.helper.generation.getPrompt(createSampleGenerationRequest({ parameters: { steps: SAMPLE_STEP_COUNT } })),
      undefined
    );
  });

  it("polls until completion, times out, and cancels both before and during sleep", async (): Promise<void> =>
  {
    const expectedAttempts = 3;
    const expectedResolvedValue = "ready";
    let attemptCount = 0;
    const resolvedValue = await GenerationApiHelper.pollUntil(
      async () =>
      {
        attemptCount += 1;
        return attemptCount >= expectedAttempts ? { isDone: true, value: expectedResolvedValue } : { isDone: false };
      },
      {
        intervalMilliseconds: SAMPLE_POLL_INTERVAL_MILLISECONDS,
        maximumIntervalMilliseconds: SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS,
        timeoutMilliseconds: SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS
      }
    );
    assert.equal(resolvedValue, expectedResolvedValue);
    assert.equal(attemptCount, expectedAttempts);

    await assert.rejects(
      () => GenerationApiHelper.pollUntil(
        async () => ({ isDone: false }),
        {
          intervalMilliseconds: SAMPLE_POLL_INTERVAL_MILLISECONDS,
          maximumIntervalMilliseconds: SAMPLE_POLL_INTERVAL_MILLISECONDS,
          timeoutMilliseconds: SAMPLE_POLL_TIMEOUT_MILLISECONDS
        }
      ),
      (error: unknown) => error instanceof GenerationError && error.code === GenerationErrorCode.Timeout
    );

    const preAbortedController = new AbortController();
    preAbortedController.abort();
    await assert.rejects(
      () => GenerationApiHelper.pollUntil(
        async () => ({ isDone: false }),
        {
          intervalMilliseconds: SAMPLE_POLL_INTERVAL_MILLISECONDS,
          timeoutMilliseconds: SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
          signal: preAbortedController.signal
        }
      ),
      (error: unknown) => error instanceof GenerationError && error.code === GenerationErrorCode.Cancelled
    );

    const midSleepController = new AbortController();
    let midSleepAttempts = 0;
    await assert.rejects(
      () => GenerationApiHelper.pollUntil(
        async () =>
        {
          midSleepAttempts += 1;
          Timers.setTimeout(() => midSleepController.abort(), SAMPLE_POLL_INTERVAL_MILLISECONDS);
          return { isDone: false };
        },
        {
          intervalMilliseconds: SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
          timeoutMilliseconds: SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS,
          signal: midSleepController.signal
        }
      ),
      (error: unknown) => error instanceof GenerationError && error.code === GenerationErrorCode.Cancelled
    );
    assert.equal(midSleepAttempts, 1);
  });

  it("buildRecipeUi renders schema-driven rows with semantic roles, overrides, and extra fields", (): void =>
  {
    const { helper } = createMockApiHelperContext();
    const request = createSampleGenerationRequest({
      outputFormat: ImageFormat.Webp,
      outputCount: 2,
      aiModel: createSampleAiModel({
        specifications:
          {
            imageGeneration:
              {
                executionMode: "synchronous" as never,
                parameters:
                  {
                    type: "object",
                    properties:
                      {
                        prompt: { type: "string", title: "Prompt", semantics: { role: GenerationParameterRole.Prompt } },
                        size: { type: "string", title: "Size", semantics: { role: GenerationParameterRole.Dimensions } },
                        width: { type: "integer", title: "Width", semantics: { role: GenerationParameterRole.Width } },
                        seed: { type: "integer", title: "Seed", semantics: { role: GenerationParameterRole.Seed } },
                        enhancePrompt: { type: "boolean", title: "Enhance prompt", semantics: { role: GenerationParameterRole.PromptEnhancement } },
                        outputCompression: { type: "integer", title: "Output compression" },
                        hiddenField: { type: "string", title: "Hidden field" }
                      }
                  }
              }
          }
      }),
      parameters:
        {
          prompt: "A lighthouse at dusk",
          size: "1024x768",
          width: 1024,
          seed: 42,
          enhancePrompt: true,
          outputCompression: 85,
          hiddenField: "skip-me"
        }
    });

    const uiContainer = helper.generation.buildRecipeUi(request, {
      excludedParameterKeys: [ "hiddenField" ],
      shouldIncludeOutputCount: true,
      parameterOverrides:
        {
          outputCompression: numberMeter(85, { minimum: 0, maximum: 100, unit: "%" })
        },
      extraFields:
        [
          { label: "Upsampled prompt", element: string("Expanded prompt") }
        ]
    });

    assert.equal(uiContainer.elements.length, 2);
    const promptSurface = uiContainer.elements[0] as SurfaceElement;
    assert.equal(promptSurface.type, "surface");
    assert.equal(promptSurface.title, "Prompt");
    assert.equal(promptSurface.elements.length, 1);
    const promptElement = promptSurface.elements[0] as StringElement;
    assert.equal(promptElement.value, "A lighthouse at dusk");
    assert.equal(promptElement.role, GenerationParameterRole.Prompt);

    const parametersSurface = uiContainer.elements[1] as SurfaceElement;
    assert.equal(parametersSurface.type, "surface");
    assert.equal(parametersSurface.title, "Parameters");
    const tableElement = parametersSurface.elements[0] as TableElement;
    assert.equal(tableElement.type, "table");
    const rowByLabel = new Map<string, UiElement>(
      tableElement.rows.map(row => [ (row.cells[0] as StringElement).value, row.cells[1] ])
    );

    assert.equal(rowByLabel.has("Prompt"), false);
    const sizeElement = rowByLabel.get("Size") as DimensionsElement;
    assert.equal(sizeElement.type, "dimensions");
    assert.equal(sizeElement.width, 1024);
    assert.equal(sizeElement.height, 768);
    assert.equal(sizeElement.role, GenerationParameterRole.Dimensions);
    const widthElement = rowByLabel.get("Width") as NumberUnboundedElement;
    assert.equal(widthElement.unit, "px");
    assert.equal(widthElement.role, GenerationParameterRole.Width);
    const seedElement = rowByLabel.get("Seed") as NumberUnboundedElement;
    assert.equal(seedElement.role, GenerationParameterRole.Seed);
    const enhancePromptElement = rowByLabel.get("Enhance prompt") as BooleanElement;
    assert.equal(enhancePromptElement.type, "boolean");
    assert.equal(enhancePromptElement.role, GenerationParameterRole.PromptEnhancement);
    const compressionElement = rowByLabel.get("Output compression") as NumberBoundedMeterElement;
    assert.equal(compressionElement.type, "number-meter");
    assert.equal(rowByLabel.has("Hidden field"), false);
    const outputFormatElement = rowByLabel.get("Output format") as StringElement;
    assert.equal(outputFormatElement.value, "WEBP");
    assert.equal(outputFormatElement.role, GenerationParameterRole.OutputFormat);
    const outputCountElement = rowByLabel.get("Output count") as NumberUnboundedElement;
    assert.equal(outputCountElement.value, 2);
    const upsampledPromptElement = rowByLabel.get("Upsampled prompt") as StringElement;
    assert.equal(upsampledPromptElement.value, "Expanded prompt");
  });

  it("orders parameter schemas with mandatory prompt first and remaining required inputs ahead of optionals", (): void =>
  {
    const baseSchema = GenerationApiHelper.createParametersSchema(
      {
        seed: { type: "integer", title: "Seed" },
        width: { type: "integer", title: "Width" },
        height: { type: "integer", title: "Height" }
      },
      [ "width", "height" ]
    );
    assert.deepEqual(Object.keys(baseSchema["properties"] as Record<string, unknown>), [ "width", "height", "seed" ]);
    assert.deepEqual(baseSchema["required"], [ "width", "height" ]);

    const withRequiredPrompt = GenerationApiHelper.withPromptParameter(baseSchema, { required: true, maximumLength: 1_000 }) as Record<string, unknown>;
    const requiredPromptProperties = withRequiredPrompt["properties"] as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(requiredPromptProperties), [ "prompt", "width", "height", "seed" ]);
    assert.deepEqual(withRequiredPrompt["required"], [ "prompt", "width", "height" ]);
    assert.equal(requiredPromptProperties["prompt"]["minLength"], 1);
    assert.equal(requiredPromptProperties["prompt"]["maxLength"], 1_000);
    assert.deepEqual(requiredPromptProperties["prompt"]["semantics"], { role: GenerationParameterRole.Prompt });

    const withOptionalPrompt = GenerationApiHelper.withPromptParameter(baseSchema, { required: false }) as Record<string, unknown>;
    const optionalPromptProperties = withOptionalPrompt["properties"] as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(optionalPromptProperties), [ "width", "height", "prompt", "seed" ]);
    assert.deepEqual(withOptionalPrompt["required"], [ "width", "height" ]);
    assert.equal(optionalPromptProperties["prompt"]["minLength"], undefined);

    assert.equal(GenerationApiHelper.withPromptParameter(undefined, undefined), undefined);
  });

  it("derives numeric recipe aspectRatio from AspectRatio, Dimensions, and Width/Height parameter roles", (): void =>
  {
    const { helper } = createMockApiHelperContext();

    function createSchemaRequest(
      properties: AiModelImageGenerationSpecificationParameters["properties"],
      parameters: Record<string, unknown>
    ): ImageGenerationRequest
    {
      return createSampleGenerationRequest({
        aiModel: createSampleAiModel({
          specifications:
            {
              imageGeneration:
                {
                  executionMode: GenerationExecutionMode.Synchronous,
                  parameters: { type: "object", properties }
                }
            }
        }),
        parameters
      });
    }

    const aspectRatioSchema =
      {
        prompt: { type: "string", semantics: { role: GenerationParameterRole.Prompt } },
        aspectRatio: { type: "string", semantics: { role: GenerationParameterRole.AspectRatio } },
        width: { type: "integer", semantics: { role: GenerationParameterRole.Width } },
        height: { type: "integer", semantics: { role: GenerationParameterRole.Height } }
      };

    // Parses colon, slash, Magnific-style suffixed enums, and named square presets
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "16:9" }), { modelTags: MODEL_TAGS }).aspectRatio, 1.7778);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "4/3" }), { modelTags: MODEL_TAGS }).aspectRatio, 1.3333);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "widescreen_16_9" }), { modelTags: MODEL_TAGS }).aspectRatio, 1.7778);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "social_story_9_16" }), { modelTags: MODEL_TAGS }).aspectRatio, 0.5625);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "square_hd" }), { modelTags: MODEL_TAGS }).aspectRatio, 1);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "1920:1080" }), { modelTags: MODEL_TAGS }).aspectRatio, 1.7778);

    // Falls back to "Width"/"Height" when "AspectRatio" is a sentinel like "auto", and omits when neither is numeric
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "auto", width: 1024, height: 768 }), { modelTags: MODEL_TAGS }).aspectRatio, 1.3333);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "auto" }), { modelTags: MODEL_TAGS }).aspectRatio, undefined);

    // Falls back to "Dimensions" role (e.g., OpenAI "1536x1024")
    const dimensionsSchema =
      {
        prompt: { type: "string", semantics: { role: GenerationParameterRole.Prompt } },
        size: { type: "string", semantics: { role: GenerationParameterRole.Dimensions } }
      };
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(dimensionsSchema, { prompt: SAMPLE_PROMPT, size: "1536x1024" }), { modelTags: MODEL_TAGS }).aspectRatio, 1.5);
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(dimensionsSchema, { prompt: SAMPLE_PROMPT, size: "auto" }), { modelTags: MODEL_TAGS }).aspectRatio, undefined);

    // Explicit caller "aspectRatio" takes precedence
    assert.equal(helper.generation.buildRecipe(createSchemaRequest(aspectRatioSchema, { prompt: SAMPLE_PROMPT, aspectRatio: "16:9" }), { modelTags: MODEL_TAGS, aspectRatio: 2.0 }).aspectRatio, 2.0);
  });

});
