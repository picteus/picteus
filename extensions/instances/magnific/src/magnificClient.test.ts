import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import { GenerationErrorCode } from "@picteus/extension-sdk";

import { FlexibleOptimizedFor, UploadContentType } from "./generated";
import { MagnificClient, MagnificError, MagnificSkinEnhancerMode } from "./magnificClient.js";


interface RecordedFetchCall
{

  readonly url: string;

  readonly method: string;

  readonly headers: Record<string, string>;

  readonly body?: BodyInit | null;

}

const TEST_API_KEY = "test-api-key";
const JSON_HEADERS = { "content-type": "application/json" };

function normalizeHeaders(headersInit?: HeadersInit): Record<string, string>
{
  const normalized: Record<string, string> = {};
  if (headersInit === undefined)
  {
    return normalized;
  }
  const headers = new Headers(headersInit);
  headers.forEach((value, key) =>
  {
    normalized[key.toLowerCase()] = value;
  });
  return normalized;
}

function createJsonResponse(payload: unknown, status = 200): Response
{
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function createUploadUrlResponse(
  uploadUrl: string,
  fileId: string,
  assetUrl: string,
  headers: Record<string, string>
): Response
{
  return createJsonResponse({
    files:
      [
        {
          upload_url: uploadUrl,
          file_id: fileId,
          headers,
          expires_in: 300,
          asset_url: assetUrl,
          asset_url_expires_in: 3600
        }
      ]
  });
}

async function withMockedFetch(
  responder: (call: RecordedFetchCall) => Response,
  callback: (client: MagnificClient, calls: readonly RecordedFetchCall[]) => Promise<void>
): Promise<void>
{
  const previousFetch: typeof globalThis.fetch = globalThis.fetch;
  const calls: RecordedFetchCall[] = [];

  globalThis.fetch = async (requestInfo: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> =>
  {
    const call: RecordedFetchCall =
      {
        url: String(requestInfo),
        method: requestInit?.method ?? "GET",
        headers: normalizeHeaders(requestInit?.headers),
        body: requestInit?.body
      };
    calls.push(call);
    return responder(call);
  };

  try
  {
    await callback(new MagnificClient(TEST_API_KEY), calls);
  }
  finally
  {
    globalThis.fetch = previousFetch;
  }
}

test("Uploads images via pre-signed URLs with detected MIME types, required headers, and failure handling", async () =>
{
  const mimeTypeCases: readonly { readonly bytes: Buffer; readonly expectedContentType: UploadContentType }[] =
    [
      { bytes: Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]), expectedContentType: UploadContentType.ImagePng },
      { bytes: Buffer.from([ 0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10 ]), expectedContentType: UploadContentType.ImageJpeg },
      { bytes: Buffer.from([ 0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50 ]), expectedContentType: UploadContentType.ImageWebp }
    ];

  // We verify MIME detection, auth header propagation, and pre-signed PUT header forwarding across all image formats.
  for (const mimeTypeCase of mimeTypeCases)
  {
    await withMockedFetch(
      call =>
      {
        if (call.url.endsWith("/v1/ai/uploads/request-url"))
        {
          return createUploadUrlResponse(
            "https://storage.example.com/upload/1",
            "file-123",
            "https://cdn.example.com/assets/file-123",
            { "x-amz-acl": "private", "content-type": mimeTypeCase.expectedContentType }
          );
        }
        return new Response(null, { status: 200 });
      },
      async (client, calls) =>
      {
        const uploaded = await client.uploadImage(mimeTypeCase.bytes);

        assert.equal(calls.length, 2);
        assert.equal(calls[0].method, "POST");
        assert.equal(calls[0].headers["x-magnific-api-key"], TEST_API_KEY);
        assert.deepEqual(JSON.parse(String(calls[0].body)), { files: [ { content_type: mimeTypeCase.expectedContentType } ] });

        assert.equal(calls[1].url, "https://storage.example.com/upload/1");
        assert.equal(calls[1].method, "PUT");
        assert.equal(calls[1].headers["x-amz-acl"], "private");
        assert.equal(calls[1].headers["content-type"], mimeTypeCase.expectedContentType);
        assert.deepEqual(uploaded, {
          fileId: "file-123",
          assetUrl: "https://cdn.example.com/assets/file-123",
          contentType: mimeTypeCase.expectedContentType
        });
      }
    );
  }

  // We verify that a failed pre-signed PUT surfaces a ProviderError with the HTTP status.
  {
    await withMockedFetch(
      call =>
      {
        if (call.url.endsWith("/v1/ai/uploads/request-url"))
        {
          return createUploadUrlResponse(
            "https://storage.example.com/upload/fail",
            "file-fail",
            "https://cdn.example.com/assets/file-fail",
            { "content-type": UploadContentType.ImagePng }
          );
        }
        return new Response("Forbidden", { status: 403 });
      },
      async client =>
      {
        await assert.rejects(
          () => client.uploadImage(mimeTypeCases[0].bytes),
          (error: unknown) =>
          {
            if (error instanceof MagnificError === false)
            {
              assert.fail("Expected MagnificError");
            }
            assert.equal(error.code, GenerationErrorCode.ProviderError);
            assert.equal(error.message, "Failed to upload image to Magnific storage (HTTP 403).");
            return true;
          }
        );
      }
    );
  }
});

test("Normalizes Magnific wire response shapes, form encoding, and Skin Enhancer mode routing", async () =>
{
  // We verify all three task response shapes and form-urlencoded background removal.
  {
    await withMockedFetch(
      call =>
      {
        if (call.url.endsWith("/v1/ai/image-style-transfer") && call.method === "POST")
        {
          return createJsonResponse({ task_id: "style-1", task_status: "IN_PROGRESS", generated: [] });
        }
        if (call.url.endsWith("/v1/ai/image-style-transfer/style-1") && call.method === "GET")
        {
          return createJsonResponse({
            data: { task_id: "style-1", status: "COMPLETED", generated: [ "https://cdn.example.com/styled.png" ] }
          });
        }
        if (call.url.endsWith("/v1/ai/beta/text-to-image/reimagine-flux") && call.method === "POST")
        {
          return createJsonResponse({
            task_id: "reimagine-1",
            status: "COMPLETED",
            generated: [ "https://cdn.example.com/reimagined.png" ]
          });
        }
        if (call.url.endsWith("/v1/ai/beta/remove-background") && call.method === "POST")
        {
          return createJsonResponse({
            high_resolution: "https://cdn.example.com/cutout.png",
            preview: "https://cdn.example.com/preview.png"
          });
        }
        throw new Error(`Unexpected request: ${call.method} ${call.url}`);
      },
      async (client, calls) =>
      {
        const styleSubmit = await client.submitStyleTransfer({ image: "src-b64", referenceImage: "ref-b64" });
        assert.deepEqual(styleSubmit, {
          taskId: "style-1",
          status: "pending",
          rawStatus: "IN_PROGRESS",
          generatedUrls: []
        });

        const stylePoll = await client.pollStyleTransfer("style-1");
        assert.deepEqual(stylePoll, {
          taskId: "style-1",
          status: "completed",
          rawStatus: "COMPLETED",
          generatedUrls: [ "https://cdn.example.com/styled.png" ]
        });

        const reimagineResult = await client.submitReimagineFlux({ image: "src-b64" });
        assert.deepEqual(reimagineResult, {
          taskId: "reimagine-1",
          status: "completed",
          rawStatus: "COMPLETED",
          generatedUrls: [ "https://cdn.example.com/reimagined.png" ]
        });

        const removeBackgroundResult = await client.submitRemoveBackground("https://cdn.example.com/source.png");
        assert.equal(removeBackgroundResult.status, "completed");
        assert.equal(removeBackgroundResult.rawStatus, "COMPLETED");
        assert.deepEqual(removeBackgroundResult.generatedUrls, [ "https://cdn.example.com/cutout.png" ]);

        const removeBackgroundCall = calls[calls.length - 1];
        assert.equal(String(removeBackgroundCall.body), "image_url=https%3A%2F%2Fcdn.example.com%2Fsource.png");
      }
    );
  }

  // We verify Skin Enhancer dispatches each mode to its dedicated endpoint with mode-specific wire fields.
  {
    await withMockedFetch(
      () => createJsonResponse({ data: { task_id: "skin-task", status: "CREATED", generated: [] } }),
      async (client, calls) =>
      {
        await client.submitSkinEnhancer(MagnificSkinEnhancerMode.Creative, { image: "img", sharpen: 10 });
        await client.submitSkinEnhancer(MagnificSkinEnhancerMode.Faithful, { image: "img", skinDetail: 85 });
        await client.submitSkinEnhancer(MagnificSkinEnhancerMode.Flexible, {
          image: "img",
          optimizedFor: FlexibleOptimizedFor.ImproveLighting
        });

        assert.equal(calls[0].url.endsWith("/v1/ai/skin-enhancer/creative"), true);
        assert.equal(JSON.parse(String(calls[0].body))["sharpen"], 10);
        assert.equal(calls[1].url.endsWith("/v1/ai/skin-enhancer/faithful"), true);
        assert.equal(JSON.parse(String(calls[1].body))["skin_detail"], 85);
        assert.equal(calls[2].url.endsWith("/v1/ai/skin-enhancer/flexible"), true);
        assert.equal(JSON.parse(String(calls[2].body))["optimized_for"], FlexibleOptimizedFor.ImproveLighting);
      }
    );
  }
});

test("Classifies HTTP response errors into GenerationErrorCode values", async () =>
{
  const statusCases: readonly { readonly status: number; readonly expectedCode: GenerationErrorCode }[] =
    [
      { status: 401, expectedCode: GenerationErrorCode.Authentication },
      { status: 403, expectedCode: GenerationErrorCode.Authentication },
      { status: 402, expectedCode: GenerationErrorCode.Quota },
      { status: 429, expectedCode: GenerationErrorCode.Quota },
      { status: 400, expectedCode: GenerationErrorCode.InvalidParameters },
      { status: 422, expectedCode: GenerationErrorCode.InvalidParameters },
      { status: 408, expectedCode: GenerationErrorCode.Timeout },
      { status: 504, expectedCode: GenerationErrorCode.Timeout },
      { status: 500, expectedCode: GenerationErrorCode.ProviderError }
    ];

  for (const statusCase of statusCases)
  {
    const errorMessage = `HTTP ${statusCase.status} failure`;
    await withMockedFetch(
      () => new Response(errorMessage, { status: statusCase.status }),
      async client =>
      {
        await assert.rejects(
          () => client.submitMystic({ prompt: "a mountain" }),
          (error: unknown) =>
          {
            if (error instanceof MagnificError === false)
            {
              assert.fail("Expected MagnificError");
            }
            assert.equal(error.code, statusCase.expectedCode);
            assert.equal(error.message, errorMessage);
            return true;
          }
        );
      }
    );
  }
});
