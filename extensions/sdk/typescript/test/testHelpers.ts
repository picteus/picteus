import {
  type AiModel,
  AiModelModality,
  ApiHelper,
  AssetKind,
  type Communicator,
  type ExtensionAiModel,
  type ExtensionApi,
  type GenerationApi,
  GenerationInputSlotRole,
  GenerationParameterRole,
  type Image,
  type ImageApi,
  type ImageGenerationRequest,
  type ImageMetadata,
  type Intent,
  type Logger,
  type LogLevel,
  PicteusExtension,
  type Repository,
  type RepositoryApi
} from "../dist/index.js";
import { ExtensionErrorHandler } from "../dist/extensionErrorHandler.js";
import { ImageGenerationHandler, type ImageGenerationHooks } from "../dist/imageGenerationHandler.js";


export const EXTENSION_IDENTIFIER = "test-extension";
export const EXTENSION_DISPLAY_NAME = "Test Extension";
export const EXTENSION_DESCRIPTION = "extension 'test-extension' ('Test Extension')";
export const IMAGE_IDENTIFIER = "image-1";
export const SECOND_IMAGE_IDENTIFIER = "image-2";
export const MASK_IMAGE_IDENTIFIER = "mask-1";
export const GENERATED_IMAGE_IDENTIFIER = "generated-image-1";
export const REPOSITORY_IDENTIFIER = "repository-1";
export const EXTENSION_REPOSITORY_IDENTIFIER = "extension-repository-1";
export const FALLBACK_REPOSITORY_IDENTIFIER = "fallback-repository-1";
export const TARGET_REPOSITORY_IDENTIFIER = "target-repository-1";
export const JOB_IDENTIFIER = "job-123";
export const PROVIDER_JOB_IDENTIFIER = "provider-job-42";
export const REMOTE_PROVIDER_JOB_IDENTIFIER = "remote-job-7";
export const MODEL_TECHNICAL_IDENTIFIER = "model-1";
export const MODEL_NAME = "Model 1";
export const SECOND_MODEL_TECHNICAL_IDENTIFIER = "model-2";
export const MODEL_TAGS = [ "TestProvider", MODEL_TECHNICAL_IDENTIFIER ];
export const SAMPLE_PROMPT = "A sunset over the ocean";
export const SAMPLE_IMAGE_BYTES = [ 1, 2, 3, 4 ];
export const SAMPLE_INCEPTION_DATE = 1_700_000_000_000;
export const DEFAULT_EDGE_SIZE = 1_024;
export const CUSTOM_WIDTH = 512;
export const CUSTOM_HEIGHT = 256;
export const SAMPLE_STEP_COUNT = 20;
export const SAMPLE_SEED = 42;
export const SAMPLE_PROGRESS_PERCENTAGE = 50;
export const SECOND_PROGRESS_PERCENTAGE = 75;
export const POLL_INTERVAL_MILLISECONDS = 2_000;
export const ESTIMATED_COST_USD = 0.05;
export const SECOND_ESTIMATED_COST_USD = 0.02;
export const SAMPLE_POLL_INTERVAL_MILLISECONDS = 5;
export const SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS = 10;
export const SAMPLE_POLL_TIMEOUT_MILLISECONDS = 25;
export const SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS = 500;
export const SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS = 2_000;
export const SAMPLE_RELATIVE_DIRECTORY = "2026/summer";
export const SAMPLE_IMAGE_BASENAME = "sunset";
export const SAMPLE_IMAGE_FILENAME = `${SAMPLE_IMAGE_BASENAME}.png`;
export const SAMPLE_PROGRESS_MESSAGE = "Halfway";
export const RENDERING_PROGRESS_MESSAGE = "Rendering";
export const QUOTA_EXCEEDED_MESSAGE = "Quota exceeded";
export const UNEXPECTED_CRASH_MESSAGE = "Unexpected crash";
export const SAFETY_BLOCKED_MESSAGE = "Blocked by safety filter";
export const INVALID_API_KEY_MESSAGE = "Invalid API key";
export const AUTHENTICATION_ERROR_TITLE = "Authentication error";
export const HTTP_BAD_GATEWAY_STATUS = 502;
export const UNAVAILABLE_ERROR_CODE = -1;

export interface RecordedApiCall
{

  readonly method: string;

  readonly arguments: unknown;

}

export interface MockApiHelperContext
{

  readonly calls: RecordedApiCall[];

  readonly helper: ApiHelper;

  readonly extensionApi: ExtensionApi;

  readonly imageApi: ImageApi;

  readonly repositoryApi: RepositoryApi;

  setImageMetadata: (metadata: ImageMetadata) => void;

  setDownloadedBlob: (blob: Blob) => void;

  setImageRecord: (image: Image) => void;

  setRepositoryRecord: (repository: Repository) => void;

}

export interface MockLoggerState
{

  readonly logger: Logger;

  readonly debugMessages: string[];

  readonly errorMessages: string[];

}

export interface MockCommunicatorState
{

  readonly communicator: Communicator;

  readonly logs: Array<{ readonly message: string; readonly level: LogLevel }>;

  readonly intents: Intent[];

}

export interface MockGenerationApiState
{

  readonly generationApi: GenerationApi;

  readonly submitCalls: unknown[];

  readonly reportCalls: unknown[];

}

export function createSampleImage(overrides?: Partial<Image>): Image
{
  return {
    id: IMAGE_IDENTIFIER,
    repositoryId: REPOSITORY_IDENTIFIER,
    name: SAMPLE_IMAGE_FILENAME,
    url: `file:///photos/${SAMPLE_RELATIVE_DIRECTORY}/${SAMPLE_IMAGE_FILENAME}`,
    inceptionDate: SAMPLE_INCEPTION_DATE,
    width: DEFAULT_EDGE_SIZE,
    height: DEFAULT_EDGE_SIZE,
    aspectRatio: 1,
    size: 2048,
    tags: [],
    features: [],
    embeddings: [],
    ...overrides
  } as Image;
}

export function createSampleRepository(overrides?: Partial<Repository>): Repository
{
  return {
    id: REPOSITORY_IDENTIFIER,
    name: "Photos",
    url: "file:///photos",
    ...overrides
  } as Repository;
}

export function createSampleAiModel(overrides?: Partial<AiModel>): AiModel
{
  return {
    technicalId: MODEL_TECHNICAL_IDENTIFIER,
    name: MODEL_NAME,
    modalities: [ AiModelModality.ImageGeneration ],
    specifications:
      {
        imageGeneration:
          {
            inputSlots:
              [
                { id: "source", role: GenerationInputSlotRole.Source, minCount: 0, maxCount: 1 },
                { id: "reference", role: GenerationInputSlotRole.Reference, minCount: 0, maxCount: 3 },
                { id: "mask", role: GenerationInputSlotRole.Mask, minCount: 0, maxCount: 1 }
              ],
            parameters:
              {
                type: "object",
                properties:
                  {
                    prompt: { type: "string", title: "Prompt", semantics: { role: GenerationParameterRole.Prompt } },
                    steps: { type: "integer", title: "Steps" }
                  }
              }
          }
      },
    ...overrides
  } as AiModel;
}

export function createSampleGenerationRequest(overrides?: Partial<ImageGenerationRequest>): ImageGenerationRequest
{
  return {
    jobId: JOB_IDENTIFIER,
    aiModel: createSampleAiModel(),
    modality: AiModelModality.ImageGeneration,
    outputCount: 1,
    inputSlots:
      [
        {
          slotId: "source",
          assets: [ { kind: AssetKind.Image, id: IMAGE_IDENTIFIER } ]
        },
        {
          slotId: "reference",
          assets: [ { kind: AssetKind.Image, id: SECOND_IMAGE_IDENTIFIER } ]
        },
        {
          slotId: "mask",
          assets: [ { kind: AssetKind.Image, id: MASK_IMAGE_IDENTIFIER } ]
        }
      ],
    parameters: { prompt: SAMPLE_PROMPT, steps: SAMPLE_STEP_COUNT },
    ...overrides
  };
}

export function createMockApiHelperContext(): MockApiHelperContext
{
  const calls: RecordedApiCall[] = [];
  let imageMetadata: ImageMetadata = { all: JSON.stringify({ software: "Picteus", seed: SAMPLE_SEED }) } as ImageMetadata;
  let downloadedBlob = new Blob([ new Uint8Array(SAMPLE_IMAGE_BYTES) ], { type: "image/png" });
  let imageRecord: Image = createSampleImage();
  let repositoryRecord: Repository = createSampleRepository();
  const extensionRepository: Repository = createSampleRepository({
    id: EXTENSION_REPOSITORY_IDENTIFIER,
    name: EXTENSION_DISPLAY_NAME,
    url: "file:///extensions/test"
  });

  const imageApi =
    {
      imageGet: async (request: unknown): Promise<Image> =>
      {
        calls.push({ method: "imageGet", arguments: request });
        return imageRecord;
      },
      imageDownload: async (request: unknown): Promise<Blob> =>
      {
        calls.push({ method: "imageDownload", arguments: request });
        return downloadedBlob;
      },
      imageGetTags: async (request: unknown): Promise<string[]> =>
      {
        calls.push({ method: "imageGetTags", arguments: request });
        return [ "existing-tag" ];
      },
      imageSetTags: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "imageSetTags", arguments: request });
      },
      imageEnsureTags: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "imageEnsureTags", arguments: request });
      },
      imageGetFeatures: async (request: unknown): Promise<unknown[]> =>
      {
        calls.push({ method: "imageGetFeatures", arguments: request });
        return [];
      },
      imageSetFeatures: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "imageSetFeatures", arguments: request });
      },
      imageEnsureFeatures: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "imageEnsureFeatures", arguments: request });
      },
      imageEnsureEmbeddings: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "imageEnsureEmbeddings", arguments: request });
      },
      imageGetMetadata: async (request: unknown): Promise<ImageMetadata> =>
      {
        calls.push({ method: "imageGetMetadata", arguments: request });
        return imageMetadata;
      },
      imageGetApplicationMetadata: async (request: unknown): Promise<{ items: unknown[] }> =>
      {
        calls.push({ method: "imageGetApplicationMetadata", arguments: request });
        return { items: [] };
      }
    } as unknown as ImageApi;

  const repositoryApi =
    {
      repositoryGet: async (request: unknown): Promise<Repository> =>
      {
        calls.push({ method: "repositoryGet", arguments: request });
        return repositoryRecord;
      },
      repositoryEnsure: async (request: unknown): Promise<Repository> =>
      {
        calls.push({ method: "repositoryEnsure", arguments: request });
        return extensionRepository;
      },
      repositoryStoreImage: async (request: unknown): Promise<Image> =>
      {
        calls.push({ method: "repositoryStoreImage", arguments: request });
        return createSampleImage({ id: GENERATED_IMAGE_IDENTIFIER });
      }
    } as unknown as RepositoryApi;

  const extensionApi =
    {
      extensionSetReport: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "extensionSetReport", arguments: request });
      },
      extensionAddDiagnostics: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "extensionAddDiagnostics", arguments: request });
      },
      extensionDeleteDiagnostics: async (request: unknown): Promise<void> =>
      {
        calls.push({ method: "extensionDeleteDiagnostics", arguments: request });
      },
      extensionSetAiModels: async (request: { aiModel: AiModel[] }): Promise<ExtensionAiModel[]> =>
      {
        calls.push({ method: "extensionSetAiModels", arguments: request });
        return request.aiModel.map(model => ({ ...model, extensionId: EXTENSION_IDENTIFIER }) as ExtensionAiModel);
      }
    } as unknown as ExtensionApi;

  const helper = new ApiHelper(
    EXTENSION_IDENTIFIER,
    () => EXTENSION_DISPLAY_NAME,
    imageApi,
    repositoryApi,
    extensionApi
  );

  return {
    calls,
    helper,
    extensionApi,
    imageApi,
    repositoryApi,
    setImageMetadata: (metadata: ImageMetadata): void =>
    {
      imageMetadata = metadata;
    },
    setDownloadedBlob: (blob: Blob): void =>
    {
      downloadedBlob = blob;
    },
    setImageRecord: (image: Image): void =>
    {
      imageRecord = image;
    },
    setRepositoryRecord: (repository: Repository): void =>
    {
      repositoryRecord = repository;
    }
  };
}

export function createMockLogger(): MockLoggerState
{
  const debugMessages: string[] = [];
  const errorMessages: string[] = [];
  const logger: Logger =
    {
      debug: (message: unknown): Logger =>
      {
        debugMessages.push(String(message));
        return logger;
      },
      info: (): Logger => logger,
      warn: (): Logger => logger,
      error: (message: unknown): Logger =>
      {
        errorMessages.push(String(message));
        return logger;
      }
    };
  return { logger, debugMessages, errorMessages };
}

export function createMockCommunicator(): MockCommunicatorState
{
  const logs: Array<{ readonly message: string; readonly level: LogLevel }> = [];
  const intents: Intent[] = [];
  const communicator =
    {
      sendLog: (message: string, level: LogLevel = "info"): void =>
      {
        logs.push({ message, level });
      },
      launchIntent: async <T>(intent: Intent): Promise<T> =>
      {
        intents.push(intent);
        return {} as T;
      }
    } as unknown as Communicator;
  return { communicator, logs, intents };
}

export function createMockGenerationApi(): MockGenerationApiState
{
  const submitCalls: unknown[] = [];
  const reportCalls: unknown[] = [];
  const generationApi =
    {
      generationSubmit: async (request: unknown): Promise<void> =>
      {
        submitCalls.push(request);
      },
      generationReport: async (request: unknown): Promise<void> =>
      {
        reportCalls.push(request);
      }
    } as unknown as GenerationApi;
  return { generationApi, submitCalls, reportCalls };
}

export function createTestImageGenerationHandler(
  generationApi: GenerationApi,
  hooks?: Partial<ImageGenerationHooks>
): ImageGenerationHandler
{
  const baseExtension = Object.create(PicteusExtension.prototype) as PicteusExtension;
  Object.defineProperty(baseExtension, "extension", {
    value: { id: EXTENSION_IDENTIFIER, name: EXTENSION_DISPLAY_NAME },
    configurable: true
  });
  const defaultExtension = baseExtension as unknown as ImageGenerationHooks;
  return new ImageGenerationHandler(generationApi, {
    onGenerateImage: hooks?.onGenerateImage ?? defaultExtension.onGenerateImage.bind(baseExtension),
    onSubmitImageGeneration: hooks?.onSubmitImageGeneration ?? defaultExtension.onSubmitImageGeneration.bind(baseExtension),
    onPollImageGeneration: hooks?.onPollImageGeneration ?? defaultExtension.onPollImageGeneration.bind(baseExtension),
    onCancelImageGeneration: hooks?.onCancelImageGeneration ?? defaultExtension.onCancelImageGeneration.bind(baseExtension)
  });
}

export function createTestErrorHandler(
  apiContext: MockApiHelperContext,
  logger: Logger
): ExtensionErrorHandler
{
  return new ExtensionErrorHandler(apiContext.helper.extension, logger, () => EXTENSION_DESCRIPTION);
}
