import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import { GenerationErrorCode } from "@picteus/extension-sdk";

import { BflClient, BflEndpointRegion, BflError, BflTaskStatusValue, resolveBflEndpointRegion } from "./bflClient.js";


interface RecordedFetchCall
{

  readonly url: string;

  readonly method: string;

  readonly headers: Record<string, string>;

  readonly body?: BodyInit | null;

}

const TEST_API_KEY = "test-bfl-api-key";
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

function createRecordingFetch(
  responder: (call: RecordedFetchCall) => Response | Promise<Response>
): { readonly fetchFunction: typeof fetch; readonly calls: RecordedFetchCall[] }
{
  const calls: RecordedFetchCall[] = [];
  const fetchFunction: typeof fetch = async (requestInfo: RequestInfo | URL, requestInit?: RequestInit): Promise<Response> =>
  {
    const call: RecordedFetchCall =
      {
        url: String(requestInfo),
        method: requestInit?.method ?? "GET",
        headers: normalizeHeaders(requestInit?.headers),
        body: requestInit?.body
      };
    calls.push(call);
    return await responder(call);
  };
  return { fetchFunction, calls };
}

test("Resolves endpoint regions to the expected global, EU, and US base URLs", () =>
{
  assert.equal(resolveBflEndpointRegion(undefined), BflEndpointRegion.GLOBAL);
  assert.equal(resolveBflEndpointRegion("unknown"), BflEndpointRegion.GLOBAL);
  assert.equal(resolveBflEndpointRegion("eu"), BflEndpointRegion.EU);
  assert.equal(resolveBflEndpointRegion("us"), BflEndpointRegion.US);

  assert.equal(new BflClient(TEST_API_KEY, BflEndpointRegion.GLOBAL).getBaseUrl(), "https://api.bfl.ai");
  assert.equal(new BflClient(TEST_API_KEY, BflEndpointRegion.EU).getBaseUrl(), "https://api.eu.bfl.ai");
  assert.equal(new BflClient(TEST_API_KEY, BflEndpointRegion.US).getBaseUrl(), "https://api.us.bfl.ai");
});

test("Submits tasks with x-key authentication and parses cost and megapixel telemetry", async () =>
{
  const { fetchFunction, calls } = createRecordingFetch(() =>
    createJsonResponse({
      id: "task-001",
      polling_url: "https://api.eu2.bfl.ai/v1/get_result?id=task-001",
      cost: 3.5,
      input_mp: 1.05,
      output_mp: 2.1
    })
  );

  const client = new BflClient(TEST_API_KEY, BflEndpointRegion.EU, { fetchFunction });
  const result = await client.submit("/v1/flux-2-pro", {
    prompt: "A misty pine forest at dawn",
    width: 1024,
    height: 1024,
    disable_pup: false,
    safety_tolerance: 2,
    output_format: "png"
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.eu.bfl.ai/v1/flux-2-pro");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].headers["x-key"], TEST_API_KEY);
  assert.equal(calls[0].headers["content-type"], "application/json");
  assert.deepEqual(result, {
    taskId: "task-001",
    pollingUrl: "https://api.eu2.bfl.ai/v1/get_result?id=task-001",
    costCredits: 3.5,
    inputMegapixels: 1.05,
    outputMegapixels: 2.1
  });
});

test("Polls regional polling_url verbatim and normalizes pending, ready, moderated, and error statuses", async () =>
{
  const regionalPollingUrl = "https://api.us1.bfl.ai/v1/get_result?id=task-002";
  const responses: readonly Response[] =
    [
      createJsonResponse({ id: "task-002", status: "Generating", progress: 0.45 }),
      createJsonResponse({
        id: "task-002",
        status: "Ready",
        cost: 4,
        result: { sample: "https://delivery.bfl.ai/signed/output.png", upsampled_prompt: "Expanded prompt" }
      }),
      createJsonResponse({
        id: "task-002",
        status: "Content Moderated",
        details: { "Moderation Reasons": [ "Violence" ] }
      }),
      createJsonResponse({ id: "task-002", status: "Request Moderated" }),
      createJsonResponse({ id: "task-002", status: "Error", details: { error: "Internal GPU fault" } })
    ];
  let responseIndex = 0;
  const { fetchFunction, calls } = createRecordingFetch(() => responses[responseIndex++]);
  const client = new BflClient(TEST_API_KEY, BflEndpointRegion.GLOBAL, { fetchFunction });

  const pendingStatus = await client.poll(regionalPollingUrl);
  assert.equal(pendingStatus.status, BflTaskStatusValue.PENDING);
  assert.equal(pendingStatus.rawStatus, "Generating");
  assert.equal(pendingStatus.progressPercentage, 45);
  assert.equal(calls[0].url, regionalPollingUrl);
  assert.equal(calls[0].headers["x-key"], TEST_API_KEY);

  const readyStatus = await client.poll(regionalPollingUrl);
  assert.equal(readyStatus.status, BflTaskStatusValue.COMPLETED);
  assert.equal(readyStatus.sampleUrl, "https://delivery.bfl.ai/signed/output.png");
  assert.equal(readyStatus.upsampledPrompt, "Expanded prompt");
  assert.equal(readyStatus.costCredits, 4);

  const contentModeratedStatus = await client.poll(regionalPollingUrl);
  assert.equal(contentModeratedStatus.status, BflTaskStatusValue.FAILED);
  assert.equal(contentModeratedStatus.failureCode, GenerationErrorCode.SafetyFilter);
  assert.match(contentModeratedStatus.failureMessage ?? "", /Violence/);

  const requestModeratedStatus = await client.poll(regionalPollingUrl);
  assert.equal(requestModeratedStatus.status, BflTaskStatusValue.FAILED);
  assert.equal(requestModeratedStatus.failureCode, GenerationErrorCode.SafetyFilter);

  const errorStatus = await client.poll(regionalPollingUrl);
  assert.equal(errorStatus.status, BflTaskStatusValue.FAILED);
  assert.equal(errorStatus.failureCode, GenerationErrorCode.ProviderError);
  assert.equal(errorStatus.failureMessage, "Internal GPU fault");
});

test("Rejects untrusted polling hosts and downloads signed delivery images without x-key", async () =>
{
  const expectedBytes = Buffer.from([ 0x89, 0x50, 0x4e, 0x47 ]);
  const { fetchFunction, calls } = createRecordingFetch(() => new Response(expectedBytes, { status: 200 }));
  const client = new BflClient(TEST_API_KEY, BflEndpointRegion.GLOBAL, { fetchFunction });

  await assert.rejects(
    () => client.poll("https://evil.example.com/v1/get_result?id=1"),
    (error: unknown) => error instanceof BflError && error.code === GenerationErrorCode.ProviderError
  );
  assert.equal(calls.length, 0);

  const downloadedBytes = await client.downloadOutputImage("https://storage.googleapis.com/bfl-delivery/image.png?sig=abc");
  assert.deepEqual(downloadedBytes, expectedBytes);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers["x-key"], undefined);
});

test("Classifies HTTP status codes and FastAPI validation payloads into GenerationErrorCode values", async () =>
{
  const errorCases: readonly { readonly status: number; readonly body: unknown; readonly expectedCode: GenerationErrorCode; readonly expectedPattern: RegExp }[] =
    [
      { status: 401, body: { detail: "Invalid API key" }, expectedCode: GenerationErrorCode.Authentication, expectedPattern: /Invalid API key/ },
      { status: 402, body: { detail: "Insufficient credits" }, expectedCode: GenerationErrorCode.Quota, expectedPattern: /Insufficient credits/ },
      { status: 429, body: { detail: "Rate limit exceeded" }, expectedCode: GenerationErrorCode.Quota, expectedPattern: /Rate limit exceeded/ },
      {
        status: 422,
        body: { detail: [ { loc: [ "body", "width" ], msg: "Input should be a multiple of 32" } ] },
        expectedCode: GenerationErrorCode.InvalidParameters,
        expectedPattern: /body\.width: Input should be a multiple of 32/
      },
      { status: 504, body: "Gateway Timeout", expectedCode: GenerationErrorCode.Timeout, expectedPattern: /Gateway Timeout/ },
      { status: 500, body: { detail: "Server error" }, expectedCode: GenerationErrorCode.ProviderError, expectedPattern: /Server error/ }
    ];

  for (const errorCase of errorCases)
  {
    const { fetchFunction } = createRecordingFetch(() =>
      typeof errorCase.body === "string"
        ? new Response(errorCase.body, { status: errorCase.status })
        : createJsonResponse(errorCase.body, errorCase.status)
    );
    const client = new BflClient(TEST_API_KEY, BflEndpointRegion.GLOBAL, { fetchFunction });

    await assert.rejects(
      () => client.getCredits(),
      (error: unknown) =>
        error instanceof BflError
        && error.code === errorCase.expectedCode
        && errorCase.expectedPattern.test(error.message)
    );
  }
});

test("Fetches credit balance from /v1/credits", async () =>
{
  const { fetchFunction, calls } = createRecordingFetch(() => createJsonResponse({ credits: 420.5 }));
  const client = new BflClient(TEST_API_KEY, BflEndpointRegion.GLOBAL, { fetchFunction });

  const credits = await client.getCredits();
  assert.equal(credits, 420.5);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.bfl.ai/v1/credits");
  assert.equal(calls[0].headers["x-key"], TEST_API_KEY);
});
