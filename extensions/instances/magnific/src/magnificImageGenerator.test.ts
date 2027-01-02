import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import {
  type AiModelImageGenerationSpecification,
  type ApiHelper,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  type ImageGenerationContext,
  type ImageGenerationRequest,
  PromptKind
} from "@picteus/extension-sdk";

import { UploadContentType } from "./generated";
import { MagnificClient, MagnificModelTechnicalId } from "./magnificClient.js";
import { PARAMETER_KEYS } from "./magnificDescriptorHelpers.js";
import { MagnificImageGenerator } from "./magnificImageGenerator.js";
import { getMagnificModelDescriptor } from "./magnificModelDescriptors.js";


const TEST_API_KEY = "test-api-key";
const JSON_HEADERS = { "content-type": "application/json" };
const TARGET_REPOSITORY_ID = "repo-1";
const SOURCE_DIRECTORY_PATH = "folder";
const SOURCE_IMAGE_ID = "src-1";
const JOB_ID = "job-1";
const PNG_SIGNATURE_BYTES = Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]);

function createJsonResponse(payload: unknown): Response
{
  return new Response(JSON.stringify(payload), { status: 200, headers: JSON_HEADERS });
}

function createUploadUrlResponse(uploadUrl: string, fileId: string, assetUrl: string): Response
{
  return createJsonResponse({
    files:
      [
        {
          upload_url: uploadUrl,
          file_id: fileId,
          headers: { "content-type": UploadContentType.ImagePng },
          expires_in: 300,
          asset_url: assetUrl,
          asset_url_expires_in: 3600
        }
      ]
  });
}

function createGenerationContext(): ImageGenerationContext
{
  return {
    signal: new AbortController().signal,
    reportProgress: async () => undefined
  } as ImageGenerationContext;
}

function createMockApiHelper(
  slotImagesByRole: Partial<Record<GenerationInputSlotRole, { readonly imageId: string; readonly bytes: Buffer }[]>> = {}
): { readonly apiHelper: ApiHelper; readonly storedImages: Record<string, unknown>[] }
{
  const storedImages: Record<string, unknown>[] = [];
  const apiHelper =
    {
      generation:
        {
          downloadSlotImages: async (_request: ImageGenerationRequest, role: GenerationInputSlotRole) =>
            slotImagesByRole[role] ?? [],
          resolveTargetRepositoryId: async () => TARGET_REPOSITORY_ID,
          getPrimarySourceImageId: () => slotImagesByRole[GenerationInputSlotRole.Source]?.[0]?.imageId,
          buildRecipe: (request: ImageGenerationRequest, options: { readonly extraInstructions?: Record<string, unknown> }) => ({
            prompt:
              {
                kind: PromptKind.Instructions,
                value:
                  {
                    ...(request.parameters ?? {}),
                    ...(options.extraInstructions ?? {})
                  }
              }
          }),
          buildRecipeUi: GenerationApiHelper.prototype.buildRecipeUi
        },
      repositories:
        {
          resolveSourceImageLocation: async () => ({ repositoryId: TARGET_REPOSITORY_ID, relativeDirectoryPath: SOURCE_DIRECTORY_PATH }),
          storeImage: async (payload: Record<string, unknown>) =>
          {
            storedImages.push(payload);
            return { id: `stored-${storedImages.length}` };
          }
        }
    } as unknown as ApiHelper;

  return { apiHelper, storedImages };
}

interface ParametersSchema
{

  readonly properties?: Record<string, Record<string, unknown>>;

  readonly required?: readonly string[];

}

function getParametersSchema(specification: AiModelImageGenerationSpecification): ParametersSchema | undefined
{
  return specification.parameters as ParametersSchema | undefined;
}

function createGenerationRequest(
  technicalId: MagnificModelTechnicalId,
  overrides: Partial<ImageGenerationRequest> = {}
): ImageGenerationRequest
{
  return {
    jobId: JOB_ID,
    aiModel: { technicalId },
    parameters: {},
    ...overrides
  } as ImageGenerationRequest;
}

test("Declares the Runway API's maximum prompt length and omits prompt on promptless models", () =>
{
  const { apiHelper } = createMockApiHelper();
  const generator = new MagnificImageGenerator(apiHelper);
  const runwaySpecification = generator.computeSpecification(MagnificModelTechnicalId.Runway);
  const promptProperty = getParametersSchema(runwaySpecification)?.properties?.[PARAMETER_KEYS.prompt];

  assert.equal(promptProperty?.["maxLength"], 1000);
  assert.equal(generator.computeSpecification(MagnificModelTechnicalId.RemoveBackground).parameters, undefined);

  const promptlessModelIds: readonly MagnificModelTechnicalId[] =
    [
      MagnificModelTechnicalId.UpscalerPrecision,
      MagnificModelTechnicalId.UpscalerPrecisionV2,
      MagnificModelTechnicalId.ImageChangeCamera,
      MagnificModelTechnicalId.SkinEnhancer
    ];
  for (const promptlessModelId of promptlessModelIds)
  {
    const properties = getParametersSchema(generator.computeSpecification(promptlessModelId))?.properties;
    assert.equal(properties?.[PARAMETER_KEYS.prompt], undefined);
  }
});

test("Declares maximum prompt lengths for documented model families", () =>
{
  const { apiHelper } = createMockApiHelper();
  const generator = new MagnificImageGenerator(apiHelper);
  const promptLengthLimits:
    readonly { readonly technicalIds: readonly MagnificModelTechnicalId[]; readonly maximumLength: number }[] =
      [
        {
          technicalIds: [ MagnificModelTechnicalId.MagnificOne ],
          maximumLength: 2_000
        },
        {
          technicalIds:
            [
              MagnificModelTechnicalId.SeedreamV45,
              MagnificModelTechnicalId.SeedreamV45Edit,
              MagnificModelTechnicalId.SeedreamV5Lite,
              MagnificModelTechnicalId.SeedreamV5LiteEdit,
              MagnificModelTechnicalId.SeedreamV5Pro,
              MagnificModelTechnicalId.SeedreamV5ProEdit,
              MagnificModelTechnicalId.ZImage
            ],
          maximumLength: 4_096
        },
        {
          technicalIds:
            [
              MagnificModelTechnicalId.RecraftV4,
              MagnificModelTechnicalId.RecraftV41,
              MagnificModelTechnicalId.RecraftV4Pro,
              MagnificModelTechnicalId.Ideogram4,
              MagnificModelTechnicalId.Ideogram45,
              MagnificModelTechnicalId.QwenImage3,
              MagnificModelTechnicalId.QwenImage3Pro
            ],
          maximumLength: 10_000
        },
        {
          technicalIds:
            [
              MagnificModelTechnicalId.NanoBananaPro,
              MagnificModelTechnicalId.NanoBananaProFlash,
              MagnificModelTechnicalId.NanoBanana21
            ],
          maximumLength: 12_000
        },
        {
          technicalIds:
            [
              MagnificModelTechnicalId.GptImage2,
              MagnificModelTechnicalId.GptImage2Edit,
              MagnificModelTechnicalId.GptImage25,
              MagnificModelTechnicalId.GptImage25Edit
            ],
          maximumLength: 32_000
        }
      ];

  for (const promptLengthLimit of promptLengthLimits)
  {
    for (const technicalId of promptLengthLimit.technicalIds)
    {
      const specification = generator.computeSpecification(technicalId);
      const promptProperty = getParametersSchema(specification)?.properties?.[PARAMETER_KEYS.prompt];

      assert.equal(promptProperty?.["maxLength"], promptLengthLimit.maximumLength, `Unexpected prompt length limit for '${technicalId}'`);
    }
  }
});

async function withMockedFetch(
  responder: (url: string, requestInit?: RequestInit) => Response,
  callback: (client: MagnificClient) => Promise<void>
): Promise<void>
{
  const previousFetch: typeof globalThis.fetch = globalThis.fetch;

  globalThis.fetch = async (requestInfo: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> =>
    responder(String(requestInfo), requestInit);

  try
  {
    await callback(new MagnificClient(TEST_API_KEY));
  }
  finally
  {
    globalThis.fetch = previousFetch;
  }
}

test("Aligns every declared model with a descriptor and enforces slot and dispatch invariants", async () =>
{
  const { apiHelper } = createMockApiHelper({
    [GenerationInputSlotRole.Source]: [ { imageId: SOURCE_IMAGE_ID, bytes: PNG_SIGNATURE_BYTES } ]
  });
  const generator = new MagnificImageGenerator(apiHelper);
  const client = new MagnificClient(TEST_API_KEY);

  // We verify every model exposed by MagnificClient resolves a matching descriptor and poll capability.
  {
    for (const model of client.getAvailableModels())
    {
      const descriptor = getMagnificModelDescriptor(model.technicalId);
      const specification = generator.computeSpecification(model.technicalId);
      assert.equal(specification.executionMode, descriptor.executionMode);
      assert.equal(specification.supportsCancel, false);
      if (specification.inputSlots !== undefined)
      {
        assert.ok(specification.inputSlots.length > 0, `Model '${model.technicalId}' declared an empty inputSlots array`);
      }
      const parametersSchema = getParametersSchema(specification);
      const properties = parametersSchema?.properties;
      const required = parametersSchema?.required ?? [];
      if (properties !== undefined)
      {
        const propertyKeys = Object.keys(properties);
        const requiredSet = new Set<string>(required);
        let hasSeenOptionalProperty = false;
        for (const propertyKey of propertyKeys)
        {
          if (requiredSet.has(propertyKey) === true)
          {
            assert.equal(
              hasSeenOptionalProperty,
              false,
              `Model '${model.technicalId}' declares required parameter '${propertyKey}' after an optional parameter`
            );
          }
          else
          {
            hasSeenOptionalProperty = true;
          }
        }

        const mandatoryPromptKey = propertyKeys.find(propertyKey =>
        {
          const semantics = properties[propertyKey]["semantics"] as { readonly role?: string } | undefined;
          return requiredSet.has(propertyKey) === true && semantics?.role === GenerationParameterRole.Prompt;
        });
        if (mandatoryPromptKey !== undefined)
        {
          assert.equal(propertyKeys[0], mandatoryPromptKey, `Model '${model.technicalId}' must declare mandatory prompt '${mandatoryPromptKey}' first`);
          assert.equal(required[0], mandatoryPromptKey, `Model '${model.technicalId}' must list mandatory prompt '${mandatoryPromptKey}' first in required`);
        }
      }
      if (descriptor.executionMode === GenerationExecutionMode.Synchronous)
      {
        assert.equal(descriptor.poll, undefined);
      }
      else
      {
        assert.equal(typeof descriptor.poll, "function");
      }
    }
  }

  // We verify required mask validation and sync/async dispatch error contracts.
  {
    await assert.rejects(
      () => generator.submitImageGeneration(
        client,
        createGenerationRequest(MagnificModelTechnicalId.IdeogramImageEdit, { parameters: { prompt: "Replace sky" } })
      ),
      (error: unknown) =>
      {
        if (error instanceof GenerationError === false)
        {
          assert.fail("Expected GenerationError");
        }
        assert.equal(error.code, GenerationErrorCode.InvalidParameters);
        assert.equal(error.message, "A mask image is required.");
        return true;
      }
    );

    await assert.rejects(
      () => generator.submitImageGeneration(
        client,
        createGenerationRequest(MagnificModelTechnicalId.SeedreamV5ProEdit, { parameters: { prompt: "Make it golden hour" } })
      ),
      (error: unknown) =>
      {
        if (error instanceof GenerationError === false)
        {
          assert.fail("Expected GenerationError");
        }
        assert.equal(error.code, GenerationErrorCode.InvalidParameters);
        assert.equal(error.message, "At least one reference image is required.");
        return true;
      }
    );

    await assert.rejects(
      () => generator.generateImage(
        client,
        createGenerationRequest(MagnificModelTechnicalId.Upscaler),
        createGenerationContext()
      ),
      (error: unknown) =>
      {
        if (error instanceof GenerationError === false)
        {
          assert.fail("Expected GenerationError");
        }
        assert.equal(error.code, GenerationErrorCode.InvalidParameters);
        assert.equal(
          error.message,
          `Magnific model '${MagnificModelTechnicalId.Upscaler}' executes asynchronously and must be invoked via submit/poll.`
        );
        return true;
      }
    );

    await assert.rejects(
      () => generator.pollImageGeneration(
        client,
        createGenerationRequest(MagnificModelTechnicalId.RemoveBackground),
        "task-1"
      ),
      (error: unknown) =>
      {
        if (error instanceof GenerationError === false)
        {
          assert.fail("Expected GenerationError");
        }
        assert.equal(error.code, GenerationErrorCode.InvalidParameters);
        assert.equal(
          error.message,
          `Magnific model '${MagnificModelTechnicalId.RemoveBackground}' executes synchronously and does not support polling.`
        );
        return true;
      }
    );
  }
});

test("Executes synchronous Remove Background and asynchronous Change Camera and Magnific One flows end to end", async () =>
{
  // We verify prompt-only Magnific One serializes clean aspect ratios on the wire without requiring a source slot.
  {
    const { apiHelper } = createMockApiHelper();
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedBody: Record<string, unknown> | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        assert.equal(url.endsWith("/v1/ai/magnific-one"), true);
        capturedBody = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
        return createJsonResponse({ data: { task_id: "m1-task", status: "IN_PROGRESS", generated: [] } });
      },
      async client =>
      {
        const result = await generator.submitImageGeneration(
          client,
          createGenerationRequest(MagnificModelTechnicalId.MagnificOne, {
            parameters: { prompt: "Editorial lighthouse at dusk", aspectRatio: "16:9", mode: "quality", resolution: "2k" }
          })
        );

        if (result.status !== "submitted")
        {
          assert.fail(`Expected submitted status, got '${result.status}'`);
        }
        assert.equal(result.providerJobId, "m1-task");
        assert.deepEqual(capturedBody, {
          prompt: "Editorial lighthouse at dusk",
          mode: "quality",
          aspect_ratio: "16:9",
          resolution: "2k"
        });
      }
    );
  }

  // We verify synchronous Remove Background uploads source bytes, invokes the cutout endpoint, and stores the full payload.
  {
    const cutoutBytes = Uint8Array.from([ 1, 2, 3 ]);
    const { apiHelper, storedImages } = createMockApiHelper({
      [GenerationInputSlotRole.Source]: [ { imageId: SOURCE_IMAGE_ID, bytes: PNG_SIGNATURE_BYTES } ]
    });
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedRemoveBackgroundBody: string | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        if (url.endsWith("/v1/ai/uploads/request-url"))
        {
          return createUploadUrlResponse("https://storage.example.com/put", "file-bg", "https://cdn.example.com/uploaded-source.png");
        }
        if (url === "https://storage.example.com/put")
        {
          return new Response(null, { status: 200 });
        }
        if (url.endsWith("/v1/ai/beta/remove-background"))
        {
          capturedRemoveBackgroundBody = String(requestInit?.body);
          return createJsonResponse({ high_resolution: "https://cdn.example.com/cutout.png" });
        }
        if (url === "https://cdn.example.com/cutout.png")
        {
          return new Response(cutoutBytes, { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      async client =>
      {
        const result = await generator.generateImage(
          client,
          createGenerationRequest(MagnificModelTechnicalId.RemoveBackground),
          createGenerationContext()
        );

        assert.equal(capturedRemoveBackgroundBody, "image_url=https%3A%2F%2Fcdn.example.com%2Fuploaded-source.png");
        assert.deepEqual(result.outputImageIds, [ "stored-1" ]);
        assert.equal(storedImages.length, 1);
        assert.equal(storedImages[0]["repositoryId"], TARGET_REPOSITORY_ID);
        assert.equal(storedImages[0]["relativeDirectoryPath"], SOURCE_DIRECTORY_PATH);
        assert.equal(storedImages[0]["parentId"], SOURCE_IMAGE_ID);
        assert.equal(storedImages[0]["sourceUrl"], "https://cdn.example.com/cutout.png");
        assert.equal((storedImages[0]["generationRequest"] as ImageGenerationRequest).jobId, JOB_ID);
        assert.equal(storedImages[0]["withSelfTag"], true);
        assert.deepEqual(storedImages[0]["bytes"], Buffer.from(cutoutBytes));
      }
    );
  }

  // We verify asynchronous Change Camera uploads the source image, polls to completion, and stores the generated output.
  {
    const cameraOutputBytes = Uint8Array.from([ 4, 5, 6 ]);
    const { apiHelper, storedImages } = createMockApiHelper({
      [GenerationInputSlotRole.Source]: [ { imageId: SOURCE_IMAGE_ID, bytes: PNG_SIGNATURE_BYTES } ]
    });
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedCameraBody: Record<string, unknown> | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        if (url.endsWith("/v1/ai/uploads/request-url"))
        {
          return createUploadUrlResponse("https://storage.example.com/put-camera", "file-cam", "https://cdn.example.com/camera-source.png");
        }
        if (url === "https://storage.example.com/put-camera")
        {
          return new Response(null, { status: 200 });
        }
        if (url.endsWith("/v1/ai/image-change-camera") && requestInit?.method === "POST")
        {
          capturedCameraBody = JSON.parse(String(requestInit.body)) as Record<string, unknown>;
          return createJsonResponse({ data: { task_id: "cam-1", status: "CREATED", generated: [] } });
        }
        if (url.endsWith("/v1/ai/image-change-camera/cam-1"))
        {
          return createJsonResponse({
            data: { task_id: "cam-1", status: "COMPLETED", generated: [ "https://cdn.example.com/cam-out.png" ] }
          });
        }
        if (url === "https://cdn.example.com/cam-out.png")
        {
          return new Response(cameraOutputBytes, { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      async client =>
      {
        const request = createGenerationRequest(MagnificModelTechnicalId.ImageChangeCamera, {
          parameters: { horizontalAngle: 90, verticalAngle: 15, zoom: 7 }
        });
        const submitted = await generator.submitImageGeneration(client, request);
        if (submitted.status !== "submitted")
        {
          assert.fail(`Expected submitted status, got '${submitted.status}'`);
        }
        assert.equal(submitted.providerJobId, "cam-1");
        assert.deepEqual(capturedCameraBody, {
          image: "https://cdn.example.com/camera-source.png",
          horizontal_angle: 90,
          vertical_angle: 15,
          zoom: 7
        });

        const polled = await generator.pollImageGeneration(client, request, submitted.providerJobId, submitted.providerState);
        if (polled.status !== "completed")
        {
          assert.fail(`Expected completed status, got '${polled.status}'`);
        }
        assert.deepEqual(polled.outputImageIds, [ "stored-1" ]);
        assert.equal(storedImages.length, 1);
        assert.equal(storedImages[0]["repositoryId"], TARGET_REPOSITORY_ID);
        assert.equal(storedImages[0]["relativeDirectoryPath"], SOURCE_DIRECTORY_PATH);
        assert.equal(storedImages[0]["parentId"], SOURCE_IMAGE_ID);
        assert.equal(storedImages[0]["sourceUrl"], "https://cdn.example.com/cam-out.png");
        assert.equal(storedImages[0]["providerJobId"], "cam-1");
        assert.deepEqual(storedImages[0]["bytes"], Buffer.from(cameraOutputBytes));
        assert.equal(String(storedImages[0]["uiContainer"]).includes("\"Model\""), false);
      }
    );
  }

  // We verify synchronous Classic Fast stores multiple inline base64 outputs without downloading from URLs.
  {
    const firstImageBytes = Buffer.from("classic-first");
    const secondImageBytes = Buffer.from("classic-second");
    const { apiHelper, storedImages } = createMockApiHelper();
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedClassicBody: Record<string, unknown> | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        assert.equal(url.endsWith("/v1/ai/text-to-image"), true);
        capturedClassicBody = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
        return createJsonResponse({
          data:
            [
              { base64: firstImageBytes.toString("base64"), has_nsfw: false },
              { base64: secondImageBytes.toString("base64"), has_nsfw: false }
            ],
          meta: {}
        });
      },
      async client =>
      {
        const result = await generator.generateImage(
          client,
          createGenerationRequest(MagnificModelTechnicalId.ClassicFast, {
            outputCount: 2,
            parameters: { prompt: "Minimalist ceramic vase", aspectRatio: "widescreen_16_9", guidanceScale: 1.5 }
          }),
          createGenerationContext()
        );

        assert.deepEqual(capturedClassicBody, {
          prompt: "Minimalist ceramic vase",
          guidance_scale: 1.5,
          image: { size: "widescreen_16_9" },
          num_images: 2
        });
        assert.deepEqual(result.outputImageIds, [ "stored-1", "stored-2" ]);
        assert.equal(storedImages.length, 2);
        assert.equal(storedImages[0]["sourceUrl"], undefined);
        assert.deepEqual(storedImages[0]["bytes"], firstImageBytes);
        assert.deepEqual(storedImages[1]["bytes"], secondImageBytes);
      }
    );
  }

  // We verify Nano Banana Pro uploads reference images with detected MIME types and sends decoded aspect ratios.
  {
    const { apiHelper } = createMockApiHelper({
      [GenerationInputSlotRole.Reference]: [ { imageId: "ref-1", bytes: PNG_SIGNATURE_BYTES } ]
    });
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedNanoBananaBody: Record<string, unknown> | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        if (url.endsWith("/v1/ai/uploads/request-url"))
        {
          return createUploadUrlResponse("https://storage.example.com/put-nb", "file-nb", "https://cdn.example.com/nb-ref.png");
        }
        if (url === "https://storage.example.com/put-nb")
        {
          return new Response(null, { status: 200 });
        }
        if (url.endsWith("/v1/ai/text-to-image/nano-banana-pro"))
        {
          capturedNanoBananaBody = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
          return createJsonResponse({ data: { task_id: "nb-1", status: "CREATED", generated: [] } });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
      async client =>
      {
        const submitted = await generator.submitImageGeneration(
          client,
          createGenerationRequest(MagnificModelTechnicalId.NanoBananaPro, {
            parameters: { prompt: "Product studio render", aspectRatio: "16:9", resolution: "2K" }
          })
        );

        if (submitted.status !== "submitted")
        {
          assert.fail(`Expected submitted status, got '${submitted.status}'`);
        }
        assert.equal(submitted.providerJobId, "nb-1");
        assert.deepEqual(capturedNanoBananaBody, {
          prompt: "Product studio render",
          reference_images: [ { image: "https://cdn.example.com/nb-ref.png", mime_type: UploadContentType.ImagePng } ],
          aspect_ratio: "16:9",
          resolution: "2K"
        });
      }
    );
  }

  // We verify Flux 2 Pro maps multiple reference images to numbered input fields and handles Task responses without generated URLs.
  {
    const secondReferenceBytes = Buffer.from("second-ref");
    const { apiHelper } = createMockApiHelper({
      [GenerationInputSlotRole.Reference]:
        [
          { imageId: "ref-1", bytes: PNG_SIGNATURE_BYTES },
          { imageId: "ref-2", bytes: secondReferenceBytes }
        ]
    });
    const generator = new MagnificImageGenerator(apiHelper);
    let capturedFluxBody: Record<string, unknown> | undefined;

    await withMockedFetch(
      (url, requestInit) =>
      {
        assert.equal(url.endsWith("/v1/ai/text-to-image/flux-2-pro"), true);
        capturedFluxBody = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
        return createJsonResponse({ data: { task_id: "flux2-1", status: "CREATED" } });
      },
      async client =>
      {
        const submitted = await generator.submitImageGeneration(
          client,
          createGenerationRequest(MagnificModelTechnicalId.Flux2Pro, {
            parameters: { prompt: "Combine both scenes", width: 1024, height: 768 }
          })
        );

        if (submitted.status !== "submitted")
        {
          assert.fail(`Expected submitted status, got '${submitted.status}'`);
        }
        assert.equal(submitted.providerJobId, "flux2-1");
        assert.deepEqual(capturedFluxBody, {
          prompt: "Combine both scenes",
          width: 1024,
          height: 768,
          input_image: PNG_SIGNATURE_BYTES.toString("base64"),
          input_image_2: secondReferenceBytes.toString("base64")
        });
      }
    );
  }
});
