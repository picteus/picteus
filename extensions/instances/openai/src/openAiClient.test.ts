import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import { AiModelModality, GenerationErrorCode } from "@picteus/extension-sdk";

import { type GenerateImageOptions, OpenAiClient, OpenAiError } from "./openAiClient.js";


const TEST_API_KEY = "test-api-key";
const OPENAI_API_BASE_URL = "https://api.openai.com/v1";
const IMAGE_MODEL_ID = "gpt-image-1";
const MINI_IMAGE_MODEL_ID = "gpt-image-1-mini";
const LATEST_IMAGE_MODEL_ID = "chatgpt-image-latest";
const SOL_VISION_MODEL_ID = "gpt-6.2-sol";
const TERRA_VISION_MODEL_ID = "gpt-6.1-terra";
const LUNA_VISION_MODEL_ID = "gpt-6-luna";
const PAST_SHUTDOWN_DATE = "2000-01-01";
const PNG_MIME_TYPE = "image/png";

function createJsonResponse(body: unknown, status: number = 200): Response
{
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function createGenerateImageOptions(overrides: Partial<GenerateImageOptions> = {}): GenerateImageOptions
{
  return {
    model: IMAGE_MODEL_ID,
    prompt: "A sunny lighthouse",
    referenceImages: [],
    outputCount: 1,
    signal: new AbortController().signal,
    ...overrides
  };
}

async function withMockedClient(
  responses: readonly Response[],
  callback: (client: OpenAiClient, capturedRequests: readonly { readonly url: string; readonly init?: RequestInit }[]) => Promise<void>
): Promise<void>
{
  const previousFetch: typeof globalThis.fetch = globalThis.fetch;
  const capturedRequests: { readonly url: string; readonly init?: RequestInit }[] = [];
  let responseIndex = 0;

  globalThis.fetch = async (requestInfo: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> =>
  {
    const url = String(requestInfo);
    if (url.startsWith("data:") === true)
    {
      return await previousFetch(requestInfo, requestInit);
    }
    capturedRequests.push({ url, init: requestInit });
    const response = responses[responseIndex];
    responseIndex++;
    assert.ok(response !== undefined, `Unexpected fetch #${responseIndex} to ${url}`);
    return response;
  };

  try
  {
    await callback(new OpenAiClient(TEST_API_KEY), capturedRequests);
  }
  finally
  {
    globalThis.fetch = previousFetch;
  }
}

test("Filters available OpenAI models", async () =>
{
  const models = [
    { id: "gpt-5", shutdown_date: PAST_SHUTDOWN_DATE },
    { id: "gpt-5-mini-2025-08-07", shutdown_date: PAST_SHUTDOWN_DATE },
    { id: "o3", shutdown_date: PAST_SHUTDOWN_DATE },
    { id: "dall-e-3", shutdown_date: null },
    { id: IMAGE_MODEL_ID, shutdown_date: null },
    { id: MINI_IMAGE_MODEL_ID, shutdown_date: null },
    { id: LATEST_IMAGE_MODEL_ID, shutdown_date: null },
    { id: SOL_VISION_MODEL_ID, shutdown_date: "9999-12-31" },
    { id: TERRA_VISION_MODEL_ID, shutdown_date: null },
    { id: LUNA_VISION_MODEL_ID, shutdown_date: null }
  ];
  const modelsResponse = createJsonResponse(
    {
      object: "list",
      data: models.map(model => ({ ...model, created: 1, object: "model", owned_by: "openai" })),
      has_more: false
    }
  );

  await withMockedClient([ modelsResponse ], async (client, capturedRequests) =>
  {
    const availableModels = await client.getAvailableModels();
    assert.equal(capturedRequests[0].url, `${OPENAI_API_BASE_URL}/models`);
    assert.equal(capturedRequests[0].init?.method, "GET");

    const imageModalities = [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing, AiModelModality.ImageInpainting ];
    const visionModalities = [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ];
    assert.deepEqual(
      availableModels.map(model => ({ technicalId: model.technicalId, name: model.name, modalities: model.modalities })),
      [
        { technicalId: IMAGE_MODEL_ID, name: "GPT Image 1", modalities: imageModalities },
        { technicalId: MINI_IMAGE_MODEL_ID, name: "GPT Image 1 Mini", modalities: imageModalities },
        { technicalId: LATEST_IMAGE_MODEL_ID, name: "ChatGPT Image Latest", modalities: imageModalities },
        { technicalId: SOL_VISION_MODEL_ID, name: "GPT-6.2 Sol", modalities: visionModalities },
        { technicalId: TERRA_VISION_MODEL_ID, name: "GPT-6.1 Terra", modalities: visionModalities },
        { technicalId: LUNA_VISION_MODEL_ID, name: "GPT-6 Luna", modalities: visionModalities }
      ]
    );
  });
});

test("Generates and edits images", async () =>
{
  const generatedImagePayload = "fake-image-bytes";
  const editedImagePayload = "edited-image-bytes";
  const generatedImageBase64 = Buffer.from(generatedImagePayload).toString("base64");
  const editedImageBase64 = Buffer.from(editedImagePayload).toString("base64");
  const expectedInputTokens = 12;
  const expectedOutputTokens = 345;
  const webpOutputCount = 2;
  const webpOutputCompression = 80;
  const responses = [
    createJsonResponse(
      {
        created: 1,
        data: [ { b64_json: generatedImageBase64 } ],
        usage: { input_tokens: expectedInputTokens, output_tokens: expectedOutputTokens, total_tokens: expectedInputTokens + expectedOutputTokens }
      }
    ),
    createJsonResponse({ created: 1, data: [ { b64_json: generatedImageBase64 } ] }),
    createJsonResponse({ created: 1, data: [ { b64_json: editedImageBase64 } ] })
  ];

  await withMockedClient(responses, async (client, capturedRequests) =>
  {
    const pngResult = await client.generateImage(
      createGenerateImageOptions({ outputFormat: "png", size: "1024x1024", quality: "high", background: "opaque", outputCompression: 85 })
    );
    assert.equal(capturedRequests[0].url, `${OPENAI_API_BASE_URL}/images/generations`);
    assert.equal(pngResult.images.length, 1);
    assert.equal(pngResult.images[0].bytes.toString("utf8"), generatedImagePayload);
    assert.equal(pngResult.inputTokens, expectedInputTokens);
    assert.equal(pngResult.outputTokens, expectedOutputTokens);
    assert.equal((JSON.parse(String(capturedRequests[0].init?.body)) as Record<string, unknown>)["output_compression"], undefined);

    await client.generateImage(
      createGenerateImageOptions(
        {
          outputCount: webpOutputCount,
          outputFormat: "webp",
          size: "1536x1024",
          quality: "medium",
          background: "transparent",
          outputCompression: webpOutputCompression
        }
      )
    );
    const webpBody = JSON.parse(String(capturedRequests[1].init?.body)) as Record<string, unknown>;
    assert.equal(webpBody["output_compression"], webpOutputCompression);
    assert.equal(webpBody["n"], webpOutputCount);

    const editResult = await client.generateImage(
      createGenerateImageOptions(
        {
          prompt: "Add a sailboat",
          referenceImages: [ { bytes: Buffer.from("source-image"), fileName: "reference-1.png", mimeType: PNG_MIME_TYPE } ],
          maskImage: { bytes: Buffer.from("mask-image"), fileName: "mask.png", mimeType: PNG_MIME_TYPE }
        }
      )
    );
    assert.equal(capturedRequests[2].url, `${OPENAI_API_BASE_URL}/images/edits`);
    assert.equal(editResult.images[0].bytes.toString("utf8"), editedImagePayload);
  });
});

test("Flags blocked generation requests", async () =>
{
  const badRequestStatus = 400;
  const blockedResponse = createJsonResponse(
    {
      error:
        {
          message: "Your request was rejected as a result of our safety system.",
          type: "image_generation_user_error",
          code: "moderation_blocked"
        }
    },
    badRequestStatus
  );

  await withMockedClient([ blockedResponse ], async client =>
  {
    await assert.rejects(
      () => client.generateImage(createGenerateImageOptions({ prompt: "Blocked prompt" })),
      (error: unknown) =>
      {
        assert.ok(error instanceof OpenAiError);
        assert.equal(error.code, GenerationErrorCode.SafetyFilter);
        assert.equal(error.status, badRequestStatus);
        return true;
      }
    );
  });
});
