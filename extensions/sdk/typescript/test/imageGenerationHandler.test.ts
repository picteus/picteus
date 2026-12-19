import { strict as assert } from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AssetKind,
  CallbackNotImplementedError,
  GenerationError,
  GenerationErrorCode,
  GenerationJobReportKind
} from "../dist/index.js";
import {
  createMockCommunicator,
  createMockGenerationApi,
  createSampleGenerationRequest,
  createTestImageGenerationHandler,
  ESTIMATED_COST_USD,
  GENERATED_IMAGE_IDENTIFIER,
  JOB_IDENTIFIER,
  POLL_INTERVAL_MILLISECONDS,
  PROVIDER_JOB_IDENTIFIER,
  QUOTA_EXCEEDED_MESSAGE,
  REMOTE_PROVIDER_JOB_IDENTIFIER,
  RENDERING_PROGRESS_MESSAGE,
  SAFETY_BLOCKED_MESSAGE,
  SAMPLE_PROGRESS_MESSAGE,
  SAMPLE_PROGRESS_PERCENTAGE,
  SECOND_ESTIMATED_COST_USD,
  SECOND_PROGRESS_PERCENTAGE,
  UNEXPECTED_CRASH_MESSAGE
} from "./testHelpers.js";


describe("ImageGenerationHandler", () =>
{

  it("reports progress and completion in execute mode", async (): Promise<void> =>
  {
    const { generationApi, reportCalls } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    const request = createSampleGenerationRequest();
    const handler = createTestImageGenerationHandler(generationApi, {
      onGenerateImage: async (_communicator, _request, context) =>
      {
        await context.reportProgress({ percentage: SAMPLE_PROGRESS_PERCENTAGE, message: SAMPLE_PROGRESS_MESSAGE });
        return {
          outputImageIds: [ GENERATED_IMAGE_IDENTIFIER ],
          usage: { cost: ESTIMATED_COST_USD }
        };
      }
    });

    await handler.handleGenerate(communicator, { mode: "execute", request });

    assert.equal(reportCalls.length, 2);
    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Progress,
          progress: { percentage: SAMPLE_PROGRESS_PERCENTAGE, message: SAMPLE_PROGRESS_MESSAGE },
          providerState: undefined,
          pollIntervalMilliseconds: undefined
        }
    });
    assert.deepEqual(reportCalls[1], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Completed,
          outputAssets: [ { kind: AssetKind.Image, id: GENERATED_IMAGE_IDENTIFIER } ],
          usage: { cost: ESTIMATED_COST_USD }
        }
    });
  });

  it("maps GenerationError and unexpected errors in execute mode", async (): Promise<void> =>
  {
    const { generationApi, reportCalls } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    const request = createSampleGenerationRequest();

    const rateLimitedHandler = createTestImageGenerationHandler(generationApi, {
      onGenerateImage: async () =>
      {
        throw new GenerationError(GenerationErrorCode.Quota, QUOTA_EXCEEDED_MESSAGE);
      }
    });
    await rateLimitedHandler.handleGenerate(communicator, { mode: "execute", request });

    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.Quota, message: QUOTA_EXCEEDED_MESSAGE }
        }
    });

    reportCalls.length = 0;
    const internalErrorHandler = createTestImageGenerationHandler(generationApi, {
      onGenerateImage: async () =>
      {
        throw new Error(UNEXPECTED_CRASH_MESSAGE);
      }
    });
    await internalErrorHandler.handleGenerate(communicator, { mode: "execute", request });

    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.Internal, message: UNEXPECTED_CRASH_MESSAGE }
        }
    });
  });

  it("aborts execute signal on cancel and suppresses CallbackNotImplementedError without providerJobId", async (): Promise<void> =>
  {
    const { generationApi, reportCalls } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    const request = createSampleGenerationRequest();
    let resolveStarted!: () => void;
    const startedPromise = new Promise<void>(resolve =>
    {
      resolveStarted = resolve;
    });

    const abortMessage = "Aborted by user";
    const handler = createTestImageGenerationHandler(generationApi, {
      onGenerateImage: async (_communicator, _request, context) =>
      {
        resolveStarted();
        await new Promise<void>((_resolve, reject) =>
        {
          context.signal.addEventListener("abort", () => reject(new Error(abortMessage)), { once: true });
        });
        return { outputImageIds: [] };
      }
    });

    const generatePromise = handler.handleGenerate(communicator, { mode: "execute", request });
    await startedPromise;
    await handler.handleCancel(communicator, { jobId: JOB_IDENTIFIER });
    await generatePromise;

    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.Cancelled, message: abortMessage }
        }
    });
  });

  it("handles submit mode for async submission, immediate completion, and errors", async (): Promise<void> =>
  {
    const { generationApi, submitCalls, reportCalls } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    const request = createSampleGenerationRequest();

    const submittedProviderState = { phase: "queued" };
    const submittedProgress = { percentage: 0, message: "Queued" };
    const asyncSubmitHandler = createTestImageGenerationHandler(generationApi, {
      onSubmitImageGeneration: async () => ({
        status: "submitted",
        providerJobId: PROVIDER_JOB_IDENTIFIER,
        providerState: submittedProviderState,
        pollIntervalMilliseconds: POLL_INTERVAL_MILLISECONDS,
        progress: submittedProgress
      })
    });
    await asyncSubmitHandler.handleGenerate(communicator, { mode: "submit", request });

    assert.equal(submitCalls.length, 1);
    assert.deepEqual(submitCalls[0], {
      id: JOB_IDENTIFIER,
      generationJobSubmit:
        {
          providerJobId: PROVIDER_JOB_IDENTIFIER,
          providerState: submittedProviderState,
          pollIntervalMilliseconds: POLL_INTERVAL_MILLISECONDS,
          progress: submittedProgress
        }
    });

    const immediateCompleteHandler = createTestImageGenerationHandler(generationApi, {
      onSubmitImageGeneration: async () => ({
        status: "completed",
        outputImageIds: [ GENERATED_IMAGE_IDENTIFIER ]
      })
    });
    await immediateCompleteHandler.handleGenerate(communicator, { mode: "submit", request });
    assert.equal((reportCalls[0] as {
      generationReportRequest: { kind: GenerationJobReportKind }
    }).generationReportRequest.kind, GenerationJobReportKind.Completed);

    reportCalls.length = 0;
    const submitErrorMessage = "Provider unreachable";
    const failingSubmitHandler = createTestImageGenerationHandler(generationApi, {
      onSubmitImageGeneration: async () =>
      {
        throw new Error(submitErrorMessage);
      }
    });
    await failingSubmitHandler.handleGenerate(communicator, { mode: "submit", request });
    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.Internal, message: submitErrorMessage }
        }
    });
  });

  it("handles poll mode for pending, completed, failed, and thrown errors", async (): Promise<void> =>
  {
    const { generationApi, reportCalls } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    const request = createSampleGenerationRequest();
    const pollPayload = { request, providerJobId: PROVIDER_JOB_IDENTIFIER, providerState: { step: 1 } };

    const nextProviderState = { step: 2 };
    const pendingHandler = createTestImageGenerationHandler(generationApi, {
      onPollImageGeneration: async () => ({
        status: "pending",
        progress: { percentage: SECOND_PROGRESS_PERCENTAGE, message: RENDERING_PROGRESS_MESSAGE },
        providerState: nextProviderState,
        pollIntervalMilliseconds: POLL_INTERVAL_MILLISECONDS
      })
    });
    await pendingHandler.handlePoll(communicator, pollPayload);
    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Progress,
          progress: { percentage: SECOND_PROGRESS_PERCENTAGE, message: RENDERING_PROGRESS_MESSAGE },
          providerState: nextProviderState,
          pollIntervalMilliseconds: POLL_INTERVAL_MILLISECONDS
        }
    });

    reportCalls.length = 0;
    const completedHandler = createTestImageGenerationHandler(generationApi, {
      onPollImageGeneration: async () => ({
        status: "completed",
        outputImageIds: [ GENERATED_IMAGE_IDENTIFIER ],
        usage: { cost: SECOND_ESTIMATED_COST_USD }
      })
    });
    await completedHandler.handlePoll(communicator, pollPayload);
    assert.equal((reportCalls[0] as {
      generationReportRequest: { kind: GenerationJobReportKind }
    }).generationReportRequest.kind, GenerationJobReportKind.Completed);

    reportCalls.length = 0;
    const failedResultHandler = createTestImageGenerationHandler(generationApi, {
      onPollImageGeneration: async () => ({
        status: "failed",
        error: { code: GenerationErrorCode.SafetyFilter, message: SAFETY_BLOCKED_MESSAGE }
      })
    });
    await failedResultHandler.handlePoll(communicator, pollPayload);
    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.SafetyFilter, message: SAFETY_BLOCKED_MESSAGE }
        }
    });

    reportCalls.length = 0;
    const pollTimeoutMessage = "Poll timed out";
    const throwingPollHandler = createTestImageGenerationHandler(generationApi, {
      onPollImageGeneration: async () =>
      {
        throw new GenerationError(GenerationErrorCode.Timeout, pollTimeoutMessage);
      }
    });
    await throwingPollHandler.handlePoll(communicator, pollPayload);
    assert.deepEqual(reportCalls[0], {
      id: JOB_IDENTIFIER,
      generationReportRequest:
        {
          kind: GenerationJobReportKind.Failed,
          error: { code: GenerationErrorCode.Timeout, message: pollTimeoutMessage }
        }
    });
  });

  it("forwards remote cancellation and rethrows CallbackNotImplementedError when providerJobId is present", async (): Promise<void> =>
  {
    const { generationApi } = createMockGenerationApi();
    const { communicator } = createMockCommunicator();
    let capturedCancel: {
      jobId: string;
      providerJobId?: string;
      providerState?: Record<string, unknown>
    } | undefined = undefined;

    const customCancelHandler = createTestImageGenerationHandler(generationApi, {
      onCancelImageGeneration: async (_communicator, jobId, providerJobId, providerState) =>
      {
        capturedCancel = { jobId, providerJobId, providerState };
      }
    });
    const cancelProviderState = { cancelUrl: "https://provider.example/cancel" };
    await customCancelHandler.handleCancel(communicator, {
      jobId: JOB_IDENTIFIER,
      providerJobId: REMOTE_PROVIDER_JOB_IDENTIFIER,
      providerState: cancelProviderState
    });
    assert.deepEqual(capturedCancel, {
      jobId: JOB_IDENTIFIER,
      providerJobId: REMOTE_PROVIDER_JOB_IDENTIFIER,
      providerState: cancelProviderState
    });

    const defaultCancelHandler = createTestImageGenerationHandler(generationApi);
    await assert.rejects(
      () => defaultCancelHandler.handleCancel(communicator, {
        jobId: JOB_IDENTIFIER,
        providerJobId: REMOTE_PROVIDER_JOB_IDENTIFIER
      }),
      CallbackNotImplementedError
    );
  });

});
