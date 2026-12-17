import {
  AssetKind,
  GenerationApi,
  GenerationErrorCode,
  GenerationJobError,
  GenerationJobProgress,
  GenerationJobReportKind,
  GenerationJobUsage,
  type GenerationReportRequest
} from "./picteus-ws-client";
import { CallbackNotImplementedError, GenerationError, PicteusError } from "./errors";
import {
  GenerationProviderState,
  ImageGenerateCancelPayload,
  ImageGeneratePayload,
  ImageGeneratePollPayload,
  ImageGenerationPollResult,
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageGenerationSubmitResult
} from "./generated/sdkModels";
import type { Communicator } from "./picteusExtension";


export interface ImageGenerationContext
{

  readonly signal: AbortSignal;

  reportProgress: (progress: GenerationJobProgress) => Promise<void>;

}

export interface ImageGenerationHooks
{

  readonly onGenerateImage: (communicator: Communicator, request: ImageGenerationRequest, context: ImageGenerationContext) => Promise<ImageGenerationResult>;

  readonly onSubmitImageGeneration: (communicator: Communicator, request: ImageGenerationRequest) => Promise<ImageGenerationSubmitResult>;

  readonly onPollImageGeneration: (communicator: Communicator, request: ImageGenerationRequest, providerJobId: string, providerState?: GenerationProviderState) => Promise<ImageGenerationPollResult>;

  readonly onCancelImageGeneration: (communicator: Communicator, jobId: string, providerJobId?: string, providerState?: GenerationProviderState) => Promise<void>;

}

export class ImageGenerationHandler
{

  private readonly activeGenerationControllers: Map<string, AbortController> = new Map<string, AbortController>();

  constructor(private readonly generationApi: GenerationApi, private readonly hooks: ImageGenerationHooks)
  {
  }

  async handleGenerate(communicator: Communicator, generatePayload: ImageGeneratePayload): Promise<void>
  {
    const { mode, request } = generatePayload;
    const jobId = request.jobId;
    if (mode === "execute")
    {
      const abortController = new AbortController();
      this.activeGenerationControllers.set(jobId, abortController);
      const context: ImageGenerationContext =
        {
          signal: abortController.signal,
          reportProgress: async (progress: GenerationJobProgress): Promise<void> =>
          {
            await this.reportProgress(jobId, progress);
          }
        };
      try
      {
        const result = await this.hooks.onGenerateImage(communicator, request, context);
        await this.reportCompleted(jobId, result.outputImageIds, result.usage);
      }
      catch (error: unknown)
      {
        await this.reportFailure(jobId, this.toGenerationJobError(error, abortController.signal.aborted));
      }
      finally
      {
        this.activeGenerationControllers.delete(jobId);
      }
    }
    else if (mode === "submit")
    {
      try
      {
        const submitResult = await this.hooks.onSubmitImageGeneration(communicator, request);
        if (submitResult.status === "completed")
        {
          await this.reportCompleted(jobId, submitResult.outputImageIds, submitResult.usage);
        }
        else
        {
          await this.generationApi.generationSubmit({
            id: jobId,
            generationJobSubmit:
              {
                providerJobId: submitResult.providerJobId,
                providerState: submitResult.providerState,
                pollIntervalMilliseconds: submitResult.pollIntervalMilliseconds,
                progress: submitResult.progress
              }
          });
        }
      }
      catch (error: unknown)
      {
        await this.reportFailure(jobId, this.toGenerationJobError(error, false));
      }
    }
  }

  async handlePoll(communicator: Communicator, pollPayload: ImageGeneratePollPayload): Promise<void>
  {
    const { request, providerJobId, providerState } = pollPayload;
    const jobId = request.jobId;
    try
    {
      const pollResult = await this.hooks.onPollImageGeneration(communicator, request, providerJobId, providerState);
      if (pollResult.status === "pending")
      {
        await this.reportProgress(jobId, pollResult.progress, pollResult.providerState, pollResult.pollIntervalMilliseconds);
      }
      else if (pollResult.status === "completed")
      {
        await this.reportCompleted(jobId, pollResult.outputImageIds, pollResult.usage);
      }
      else
      {
        await this.reportFailure(jobId, pollResult.error);
      }
    }
    catch (error: unknown)
    {
      await this.reportFailure(jobId, this.toGenerationJobError(error, false));
    }
  }

  async handleCancel(communicator: Communicator, cancelPayload: ImageGenerateCancelPayload): Promise<void>
  {
    const activeController = this.activeGenerationControllers.get(cancelPayload.jobId);
    if (activeController !== undefined)
    {
      activeController.abort();
    }
    try
    {
      await this.hooks.onCancelImageGeneration(communicator, cancelPayload.jobId, cancelPayload.providerJobId, cancelPayload.providerState);
    }
    catch (error: unknown)
    {
      // Synchronous models rely on context.signal for cancellation and do not need to override onCancelImageGeneration()
      if (error instanceof CallbackNotImplementedError && cancelPayload.providerJobId === undefined)
      {
        return;
      }
      throw error;
    }
  }

  private async sendReport(jobId: string, generationReportRequest: GenerationReportRequest): Promise<void>
  {
    await this.generationApi.generationReport({ id: jobId, generationReportRequest });
  }

  private async reportProgress(jobId: string, progress?: GenerationJobProgress, providerState?: GenerationProviderState, pollIntervalMilliseconds?: number): Promise<void>
  {
    await this.sendReport(jobId, {
      kind: GenerationJobReportKind.Progress,
      progress,
      providerState,
      pollIntervalMilliseconds
    });
  }

  private async reportCompleted(jobId: string, outputImageIds: string[], usage?: GenerationJobUsage): Promise<void>
  {
    await this.sendReport(jobId, {
      kind: GenerationJobReportKind.Completed,
      outputAssets: outputImageIds.map(imageId => ({ kind: AssetKind.Image, id: imageId })),
      usage
    });
  }

  private async reportFailure(jobId: string, error: GenerationJobError): Promise<void>
  {
    await this.sendReport(jobId, {
      kind: GenerationJobReportKind.Failed,
      error
    });
  }

  private toGenerationJobError(error: unknown, isAborted: boolean): GenerationJobError
  {
    if (error instanceof GenerationError)
    {
      return { code: error.code, message: error.message };
    }
    if (isAborted === true || (error instanceof Error && error.name === "AbortError"))
    {
      const message = error instanceof Error && error.message.length > 0
        ? error.message
        : "The image generation job was cancelled";
      return { code: GenerationErrorCode.Cancelled, message };
    }
    return {
      code: GenerationErrorCode.Internal,
      message: PicteusError.extractMessage(error)
    };
  }

}
