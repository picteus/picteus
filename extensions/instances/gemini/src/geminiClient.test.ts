import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import {
  type AiModelImageGenerationSpecification,
  AiModelModality,
  type ApiHelper,
  GenerationErrorCode
} from "@picteus/extension-sdk";

import { GeminiClient, GeminiError, type GenerateImageOptions } from "./geminiClient.js";
import { GeminiImageGenerator } from "./geminiImageGenerator.js";


const TEST_API_KEY = "test-api-key";
const MODEL_NAME_PREFIX = "models/";
const IMAGE_MODEL_ID = "gemini-3-pro-image-preview";
const FLASH_IMAGE_MODEL_ID = "gemini-2.5-flash-image";
const NANO_BANANA_MODEL_ID = "nano-banana-pro-preview";
const VISION_MODEL_ID = "gemini-2.5-flash";
const PNG_MIME_TYPE = "image/png";

function createJsonResponse(body: unknown, status: number = 200): Response
{
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function getPromptDescription(specification: AiModelImageGenerationSpecification): string | undefined
{
  const parameters = specification.parameters as {
    readonly properties?: Record<string, { readonly description?: string }>;
  } | undefined;
  return parameters?.properties?.["prompt"]?.description;
}

function createGenerateImageOptions(overrides: Partial<GenerateImageOptions> = {}): GenerateImageOptions
{
  return {
    model: IMAGE_MODEL_ID,
    prompt: "A cat eating a banana",
    aspectRatio: "16:9",
    referenceImages: [],
    signal: new AbortController().signal,
    ...overrides
  };
}

async function withMockedClient(
  responses: readonly Response[],
  callback: (client: GeminiClient, capturedRequests: readonly { readonly url: string; readonly init?: RequestInit }[]) => Promise<void>
): Promise<void>
{
  const previousFetch: typeof globalThis.fetch = globalThis.fetch;
  const capturedRequests: { readonly url: string; readonly init?: RequestInit }[] = [];
  let responseIndex = 0;

  globalThis.fetch = async (requestInfo: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> =>
  {
    capturedRequests.push({ url: String(requestInfo), init: requestInit });
    const response = responses[responseIndex];
    responseIndex++;
    assert.ok(response !== undefined, `Unexpected fetch #${responseIndex} to ${String(requestInfo)}`);
    return response;
  };

  try
  {
    await callback(new GeminiClient(TEST_API_KEY), capturedRequests);
  }
  finally
  {
    globalThis.fetch = previousFetch;
  }
}

test("Filters available Gemini models", async () =>
{
  const modelsResponse = createJsonResponse(
    {
      models: [
        { name: `${MODEL_NAME_PREFIX}${IMAGE_MODEL_ID}`, displayName: "Gemini 3 Pro Image", inputTokenLimit: 65_536 },
        { name: `${MODEL_NAME_PREFIX}${FLASH_IMAGE_MODEL_ID}`, displayName: "Gemini 2.5 Flash Image", inputTokenLimit: 32_768 },
        { name: `${MODEL_NAME_PREFIX}${NANO_BANANA_MODEL_ID}`, displayName: "Nano Banana Pro" },
        { name: `${MODEL_NAME_PREFIX}${VISION_MODEL_ID}`, displayName: "Gemini 2.5 Flash", inputTokenLimit: 1_048_576 },
        { name: `${MODEL_NAME_PREFIX}imagen-3.0-generate-002`, displayName: "Imagen 3" },
        { name: `${MODEL_NAME_PREFIX}text-embedding-004`, displayName: "Text Embedding" }
      ]
    }
  );

  await withMockedClient([ modelsResponse ], async client =>
  {
    const availableModels = await client.getAvailableModels();
    const imageModalities = [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ];
    const visionModalities = [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ];
    assert.deepEqual(
      availableModels.map(model => ({ technicalId: model.technicalId, modalities: model.modalities, inputTokenLimit: model.inputTokenLimit })),
      [
        { technicalId: IMAGE_MODEL_ID, modalities: imageModalities, inputTokenLimit: 65_536 },
        { technicalId: FLASH_IMAGE_MODEL_ID, modalities: imageModalities, inputTokenLimit: 32_768 },
        { technicalId: NANO_BANANA_MODEL_ID, modalities: imageModalities, inputTokenLimit: undefined },
        { technicalId: VISION_MODEL_ID, modalities: visionModalities, inputTokenLimit: 1_048_576 }
      ]
    );

    const generator = new GeminiImageGenerator({} as ApiHelper);
    const proSpecification = generator.computeSpecification(IMAGE_MODEL_ID, availableModels[0].inputTokenLimit);
    assert.equal(getPromptDescription(proSpecification), "Describe the image to generate or edit (input limit: 65,536 tokens, shared with reference images).");

    const nanoSpecification = generator.computeSpecification(NANO_BANANA_MODEL_ID, availableModels[2].inputTokenLimit);
    assert.equal(getPromptDescription(nanoSpecification), "Describe the image to generate or edit.");
  });
});

test("Generates images and flags safety blocks", async () =>
{
  const sampleImageBase64 = Buffer.from("gemini-image-bytes").toString("base64");
  const referenceBase64 = Buffer.from("reference-bytes").toString("base64");
  const expectedInputTokens = 24;
  const expectedOutputTokens = 1_290;

  const successResponse = createJsonResponse(
    {
      candidates: [
        {
          content: { parts: [ { inlineData: { mimeType: PNG_MIME_TYPE, data: sampleImageBase64 } } ] },
          finishReason: "STOP"
        }
      ],
      usageMetadata: { promptTokenCount: expectedInputTokens, candidatesTokenCount: expectedOutputTokens }
    }
  );
  const blockedResponse = createJsonResponse(
    {
      candidates: [
        {
          content: { parts: [ { text: "Cannot generate this image." } ] },
          finishReason: "IMAGE_SAFETY"
        }
      ]
    }
  );

  await withMockedClient([ successResponse, blockedResponse ], async (client, capturedRequests) =>
  {
    const result = await client.generateImage(
      createGenerateImageOptions({ referenceImages: [ { data: referenceBase64, mimeType: PNG_MIME_TYPE } ] })
    );
    assert.equal(result.images.length, 1);
    assert.equal(result.images[0].data, sampleImageBase64);
    assert.equal(result.images[0].mimeType, PNG_MIME_TYPE);
    assert.equal(result.inputTokens, expectedInputTokens);
    assert.equal(result.outputTokens, expectedOutputTokens);

    const requestBody = JSON.parse(String(capturedRequests[0].init?.body)) as {
      readonly contents: Array<{ readonly parts: Array<{ readonly text?: string; readonly inlineData?: { readonly data: string } }> }>
    };
    assert.equal(requestBody.contents[0].parts.some(part => part.inlineData?.data === referenceBase64), true);

    await assert.rejects(
      () => client.generateImage(createGenerateImageOptions({ prompt: "Blocked prompt", aspectRatio: "1:1" })),
      (error: unknown) =>
      {
        assert.ok(error instanceof GeminiError);
        assert.equal(error.code, GenerationErrorCode.SafetyFilter);
        return true;
      }
    );
  });
});
