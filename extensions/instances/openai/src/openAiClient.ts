import { Buffer } from "node:buffer";

import OpenAI, { APIError, AuthenticationError, RateLimitError, toFile, type Uploadable } from "openai";
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessage
} from "openai/resources/chat/completions";
import type {
  ImageEditParamsNonStreaming,
  ImageGenerateParamsNonStreaming,
  ImagesResponse
} from "openai/resources/images";
import { type AiModel, AiModelModality, GenerationErrorCode, Helper } from "@picteus/extension-sdk";


type ExtraCompletionParameters = Omit<ChatCompletionCreateParamsNonStreaming, "model" | "messages" | "max_tokens" | "max_completion_tokens">;

interface TagExtractionStrategy
{

  readonly prompt: string;
  readonly extraParameters: ExtraCompletionParameters;
  readonly parseTags: (message: ChatCompletionMessage | undefined) => string[] | undefined;

}

const SELECT_TAGS_NAME = "select_tags";

// Lists regexes matching o-series, GPT-5 / GPT-6+ unified reasoning models, and ChatGPT Instant aliases
const REASONING_VISION_PATTERNS: readonly RegExp[] = [
  /^o\d+(?:[-.]|$)/,
  /^gpt-(?:[5-9]|\d{2,})(?:[-.]|$)/,
  /^(?:chatgpt-(?:[5-9]|\d{2,})|chat-latest)(?:[-.]|$)/
];

const EXTRA_REASONING_PREFIXES: readonly string[] = [
  "codex", "gpt-oss", "computer-use", "gpt-daybreak", "gpt-rosalind"
];

const VISION_EXCLUDED_SUBSTRINGS: readonly string[] = [
  "text-embedding", "embedding", "whisper", "tts", "audio", "realtime", "transcribe",
  "moderation", "dall-e", "gpt-image", "chatgpt-image", "gpt-live", "gpt-oss",
  "babbage", "davinci", "instruct", "search-preview", "computer-use", "codex",
  // Excludes Responses-API-only variants unsupported in v1/chat/completions
  "deep-research", "-pro", "-cyber", "gpt-daybreak", "gpt-rosalind",
  // Excludes text-only snapshots within otherwise multimodal families
  "o1-mini", "o1-preview", "o3-mini"
];

// Lists GPT-5.4+ and GPT-6+ families where Chat Completions does not support tool calling with default reasoning effort
const UNSUPPORTED_CHAT_TOOL_PATTERNS: readonly RegExp[] = [
  /^gpt-5\.(?:[4-9]|\d{2,})(?:[-.]|$)/,
  /^gpt-(?:[6-9]|\d{2,})(?:[-.]|$)/
];

// Lists regexes matching GPT Image models supporting the image generation and editing endpoints
const IMAGE_GENERATION_PATTERNS: readonly RegExp[] = [
  /^gpt-image(?:[-.]|$)/,
  /^chatgpt-image(?:[-.]|$)/
];

// Lists error codes indicating that OpenAI blocked the request for safety or moderation reasons
const CONTENT_BLOCKING_ERROR_CODES: ReadonlySet<string> = new Set<string>(
  [
    "content_policy_violation",
    "moderation_blocked"
  ]
);


export type OpenAiImageSize = "auto" | "1024x1024" | "1536x1024" | "1024x1536";

export type OpenAiImageQuality = "auto" | "low" | "medium" | "high";

export type OpenAiImageBackground = "auto" | "opaque" | "transparent";

export type OpenAiImageOutputFormat = "png" | "jpeg" | "webp";

export interface OpenAiReferenceImage
{

  readonly bytes: Buffer;
  readonly fileName: string;
  readonly mimeType: string;

}

export interface GenerateImageOptions
{

  readonly model: string;
  readonly prompt: string;
  readonly referenceImages: readonly OpenAiReferenceImage[];
  readonly maskImage?: OpenAiReferenceImage;
  readonly outputCount: number;
  readonly outputFormat?: OpenAiImageOutputFormat;
  readonly size?: OpenAiImageSize;
  readonly quality?: OpenAiImageQuality;
  readonly background?: OpenAiImageBackground;
  readonly outputCompression?: number;
  readonly signal: AbortSignal;

}

export interface GeneratedImage
{

  readonly bytes: Buffer;

}

export interface TokenUsage
{

  readonly inputTokens?: number;
  readonly outputTokens?: number;

}

export interface BaseResponseResult
{

  readonly durationInMilliseconds: number;
  readonly model: string;

}

export interface GenerateImageResult extends BaseResponseResult, TokenUsage
{

  readonly images: GeneratedImage[];

}

export interface BaseRequestOptions
{

  readonly model: string;
  readonly imageBase64: string;
  readonly maximumTokens?: number;

}

export interface ChatRequestOptions extends BaseRequestOptions
{

  readonly prompt: string;

}

export interface TagExtractionOptions extends BaseRequestOptions
{

  readonly tags: string[];
  readonly promptTemplate: string;

}

export interface ChatResponseResult extends BaseResponseResult, TokenUsage
{

  readonly content: string;

}

export interface TagExtractionResult extends BaseResponseResult
{

  readonly tags: string[];

}

export type OpenAiModel = Omit<AiModel, "specifications">;

export interface OpenAiApiHealth
{

  readonly isReady: boolean;
  readonly isApiKeyInvalid: boolean;
  readonly details?: string;

}

export interface OpenAiErrorOptions
{

  readonly code?: GenerationErrorCode;
  readonly status?: number;
  readonly cause?: unknown;

}

export class OpenAiError extends Error
{

  public readonly code: GenerationErrorCode;

  public readonly status?: number;

  constructor(message: string, options?: OpenAiErrorOptions)
  {
    super(message);
    this.name = "OpenAiError";
    this.code = options?.code ?? GenerationErrorCode.ProviderError;
    this.status = options?.status;
    this.cause = options?.cause;
  }

}

export class OpenAiClient
{

  private readonly openai: OpenAI;

  constructor(apiKey: string)
  {
    this.openai = new OpenAI({ apiKey });
  }

  public async checkHealth(timeoutInMilliseconds: number = 5_000): Promise<OpenAiApiHealth>
  {
    try
    {
      await this.openai.models.list(
        {
          timeout: timeoutInMilliseconds,
          maxRetries: 0
        }
      );
      return {
        isReady: true,
        isApiKeyInvalid: false
      };
    }
    catch (error: unknown)
    {
      const openAiError = this.createOpenAiError(error);
      return {
        isReady: false,
        isApiKeyInvalid: openAiError.code === GenerationErrorCode.Authentication,
        details: openAiError.message
      };
    }
  }

  public async getAvailableModels(): Promise<OpenAiModel[]>
  {
    try
    {
      const retrievedModels: OpenAiModel[] = [];
      const seenModelIdentifiers: Set<string> = new Set<string>();
      const currentTimestamp: number = Date.now();

      for await (const modelInfo of await this.openai.models.list())
      {
        const isImageGeneration: boolean = this.isImageGenerationModel(modelInfo.id);
        if (
          (isImageGeneration === true || this.isVisionCapableModel(modelInfo.id) === true) &&
          this.hasModelShutdownPassed(modelInfo.shutdown_date, currentTimestamp) === false &&
          seenModelIdentifiers.has(modelInfo.id) === false
        )
        {
          seenModelIdentifiers.add(modelInfo.id);
          retrievedModels.push(
            {
              technicalId: modelInfo.id,
              name: this.formatModelName(modelInfo.id),
              comment: isImageGeneration === true ? `OpenAI image generation model (${modelInfo.id})` : `OpenAI vision model (${modelInfo.id})`,
              modalities: isImageGeneration === true
                ? [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing, AiModelModality.ImageInpainting ]
                : [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
            }
          );
        }
      }

      return retrievedModels;
    }
    catch (error: unknown)
    {
      throw this.createOpenAiError(error, "Failed to retrieve available models from the OpenAI API");
    }
  }

  public async generateChatCompletion(options: ChatRequestOptions): Promise<ChatResponseResult>
  {
    const startTimestamp: number = Date.now();
    const response: ChatCompletion = await this.createVisionCompletion(
      options,
      options.prompt,
      undefined,
      "The request to the OpenAI API failed"
    );

    return {
      content: this.extractTextFromMessage(response.choices?.[0]?.message),
      durationInMilliseconds: Date.now() - startTimestamp,
      model: response.model ?? options.model,
      inputTokens: response.usage?.prompt_tokens,
      outputTokens: response.usage?.completion_tokens
    };
  }

  public async extractTags(options: TagExtractionOptions): Promise<TagExtractionResult>
  {
    const startTimestamp: number = Date.now();
    const promptText: string = options.promptTemplate.replace(Helper.TAGS_PLACEHOLDER, options.tags.join(", "));
    const candidateTagsSet: Set<string> = new Set<string>(options.tags);
    // noinspection SqlResolve
    const description: string = "Select the tags from the candidate list that accurately apply to the image.";
    const tagSelectionSchema: Record<string, unknown> =
      {
        type: "object",
        properties:
          {
            tags:
              {
                type: "array",
                description: "The list of selected tags that apply to the image.",
                items: { type: "string", enum: options.tags }
              }
          },
        required: [ "tags" ],
        additionalProperties: false
      };

    const strategies: TagExtractionStrategy[] = [];
    if (this.supportsChatCompletionsToolCalling(options.model) === true)
    {
      strategies.push(
        {
          prompt: promptText,
          extraParameters:
            {
              tools: [
                {
                  type: "function",
                  function: { name: SELECT_TAGS_NAME, description, strict: true, parameters: tagSelectionSchema }
                }
              ],
              tool_choice: { type: "function", function: { name: SELECT_TAGS_NAME } }
            },
          parseTags: message => this.extractTagsFromToolCalls(message, candidateTagsSet)
        }
      );
    }

    strategies.push(
      {
        prompt: promptText,
        extraParameters:
          {
            response_format:
              {
                type: "json_schema",
                json_schema: { name: SELECT_TAGS_NAME, description, strict: true, schema: tagSelectionSchema }
              }
          },
        parseTags: message =>
        {
          const rawText: string = this.extractTextFromMessage(message);
          return rawText.length > 0 ? this.parseCandidateTagsFromText(rawText, options.tags, candidateTagsSet) : undefined;
        }
      },
      {
        prompt: `${promptText}\n\nReturn ONLY a JSON object in the exact format: {"tags": ["tag1", "tag2"]} containing only matching tags from the candidate list.`,
        extraParameters: { response_format: { type: "json_object" } },
        parseTags: message => this.parseCandidateTagsFromText(this.extractTextFromMessage(message), options.tags, candidateTagsSet)
      }
    );

    for (let index = 0; index < strategies.length; index++)
    {
      const strategy: TagExtractionStrategy = strategies[index];
      const isLastStrategy: boolean = index === strategies.length - 1;

      try
      {
        const response: ChatCompletion = await this.createVisionCompletion(
          options,
          strategy.prompt,
          strategy.extraParameters,
          isLastStrategy === true ? "The tag extraction request to the OpenAI API failed" : undefined
        );
        const matchedTags: string[] | undefined = strategy.parseTags(response.choices?.[0]?.message);
        if (matchedTags !== undefined || isLastStrategy === true)
        {
          return {
            tags: matchedTags ?? [],
            durationInMilliseconds: Date.now() - startTimestamp,
            model: response.model ?? options.model
          };
        }
      }
      catch (error: unknown)
      {
        const openAiError: OpenAiError = this.createOpenAiError(error);
        if (isLastStrategy === true || openAiError.code === GenerationErrorCode.Authentication || openAiError.code === GenerationErrorCode.Quota)
        {
          throw openAiError;
        }
      }
    }

    return { tags: [], durationInMilliseconds: Date.now() - startTimestamp, model: options.model };
  }

  public async generateImage(options: GenerateImageOptions): Promise<GenerateImageResult>
  {
    const startTimestamp: number = Date.now();
    const shouldIncludeCompression: boolean = options.outputCompression !== undefined
      && (options.outputFormat === "jpeg" || options.outputFormat === "webp");
    const commonParameters =
      {
        model: options.model,
        prompt: options.prompt,
        n: options.outputCount,
        ...(options.size !== undefined ? { size: options.size } : {}),
        ...(options.quality !== undefined ? { quality: options.quality } : {}),
        ...(options.background !== undefined ? { background: options.background } : {}),
        ...(options.outputFormat !== undefined ? { output_format: options.outputFormat } : {}),
        ...(shouldIncludeCompression === true ? { output_compression: options.outputCompression } : {})
      };

    let response: ImagesResponse;
    try
    {
      if (options.referenceImages.length > 0)
      {
        const uploadableImages: Uploadable[] = await Promise.all(
          options.referenceImages.map(referenceImage => toFile(referenceImage.bytes, referenceImage.fileName, { type: referenceImage.mimeType }))
        );
        const uploadableMask: Uploadable | undefined = options.maskImage === undefined
          ? undefined
          : await toFile(options.maskImage.bytes, options.maskImage.fileName, { type: options.maskImage.mimeType });
        const editParameters: ImageEditParamsNonStreaming =
          {
            ...commonParameters,
            image: uploadableImages.length === 1 ? uploadableImages[0] : uploadableImages,
            ...(uploadableMask !== undefined ? { mask: uploadableMask } : {})
          };
        response = await this.openai.images.edit(editParameters, { signal: options.signal });
      }
      else
      {
        const generateParameters: ImageGenerateParamsNonStreaming = commonParameters;
        response = await this.openai.images.generate(generateParameters, { signal: options.signal });
      }
    }
    catch (error: unknown)
    {
      throw this.createOpenAiError(error);
    }

    const images: GeneratedImage[] = await this.extractGeneratedImages(response, options.signal);

    return {
      images,
      durationInMilliseconds: Date.now() - startTimestamp,
      model: options.model,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens
    };
  }

  public isImageGenerationModel(modelId: string): boolean
  {
    const baseModelId: string = this.normalizeBaseModelId(modelId);
    return IMAGE_GENERATION_PATTERNS.some(pattern => pattern.test(baseModelId));
  }

  public isReasoningModel(modelId: string): boolean
  {
    const baseModelId: string = this.normalizeBaseModelId(modelId);
    return REASONING_VISION_PATTERNS.some(pattern => pattern.test(baseModelId)) || EXTRA_REASONING_PREFIXES.some(prefix => baseModelId.startsWith(prefix));
  }

  public isVisionCapableModel(modelId: string): boolean
  {
    const baseModelId: string = this.normalizeBaseModelId(modelId);
    return !VISION_EXCLUDED_SUBSTRINGS.some(excluded => baseModelId.includes(excluded)) && REASONING_VISION_PATTERNS.some(pattern => pattern.test(baseModelId));
  }

  private async extractGeneratedImages(response: ImagesResponse, signal: AbortSignal): Promise<GeneratedImage[]>
  {
    const images: GeneratedImage[] = [];
    for (const item of response.data ?? [])
    {
      if (typeof item.b64_json === "string" && item.b64_json.length > 0)
      {
        images.push({ bytes: Buffer.from(item.b64_json, "base64") });
      }
      else if (typeof item.url === "string" && item.url.length > 0)
      {
        try
        {
          const imageResponse = await fetch(item.url, { signal });
          if (imageResponse.ok === false)
          {
            throw new OpenAiError(
              `Failed to download the generated image from OpenAI (HTTP ${imageResponse.status})`,
              { code: GenerationErrorCode.ProviderError, status: imageResponse.status }
            );
          }
          images.push({ bytes: Buffer.from(await imageResponse.arrayBuffer()) });
        }
        catch (error: unknown)
        {
          throw this.createOpenAiError(error);
        }
      }
    }

    if (images.length === 0)
    {
      throw new OpenAiError("OpenAI returned a response without any generated image");
    }

    return images;
  }

  private hasModelShutdownPassed(shutdownDate: string | null | undefined, currentTimestamp: number): boolean
  {
    if (shutdownDate === undefined || shutdownDate === null)
    {
      return false;
    }

    const shutdownTimestamp: number = Date.parse(shutdownDate);
    return Number.isFinite(shutdownTimestamp) && shutdownTimestamp <= currentTimestamp;
  }

  private async createVisionCompletion(
    options: BaseRequestOptions,
    prompt: string,
    extraParameters?: ExtraCompletionParameters,
    errorPrefix?: string
  ): Promise<ChatCompletion>
  {
    const isReasoning: boolean = this.isReasoningModel(options.model);
    const supportsReasoningEffort: boolean = isReasoning && !this.normalizeBaseModelId(options.model).includes("chat-latest");
    const tokenParameters: { max_completion_tokens?: number; max_tokens?: number } =
      options.maximumTokens === undefined
        ? {}
        : isReasoning
          ? { max_completion_tokens: options.maximumTokens }
          : { max_tokens: options.maximumTokens };

    try
    {
      return await this.openai.chat.completions.create(
        {
          model: options.model,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image_url",
                  image_url: { url: `data:image/jpeg;base64,${options.imageBase64}`, detail: "auto" }
                },
                {
                  type: "text",
                  text: prompt
                }
              ]
            }
          ],
          ...(supportsReasoningEffort === true ? { reasoning_effort: "low" } : {}),
          ...extraParameters,
          ...tokenParameters
        }
      );
    }
    catch (error: unknown)
    {
      throw this.createOpenAiError(error, errorPrefix);
    }
  }

  private normalizeBaseModelId(modelId: string): string
  {
    const withoutFineTunePrefix: string = modelId.trim().toLowerCase().replace(/^ft[:-]/, "");
    const colonIndex: number = withoutFineTunePrefix.indexOf(":");
    return colonIndex === -1 ? withoutFineTunePrefix : withoutFineTunePrefix.slice(0, colonIndex);
  }

  private formatModelName(modelId: string): string
  {
    const dateMatch: RegExpMatchArray | null = modelId.match(/^(.*)-(\d{4}-\d{2}-\d{2})$/);
    const baseName: string = dateMatch !== null ? dateMatch[1] : modelId;
    const snapshotDate: string | undefined = dateMatch !== null ? dateMatch[2] : undefined;
    const tokens: string[] = baseName.split("-").filter(token => token.length > 0);
    if (tokens.length === 0)
    {
      return modelId;
    }

    const formattedParts: string[] = [];
    let tokenIndex = 0;
    const firstTokenLower: string = tokens[0].toLowerCase();
    if (firstTokenLower === "gpt" && tokens.length > 1 && /^\d+(?:\.\d+)*$/.test(tokens[1]) === true)
    {
      formattedParts.push(`GPT-${tokens[1]}`);
      tokenIndex = 2;
    }
    else if (firstTokenLower === "gpt")
    {
      formattedParts.push("GPT");
      tokenIndex = 1;
    }
    else if (firstTokenLower === "chatgpt")
    {
      formattedParts.push("ChatGPT");
      tokenIndex = 1;
    }
    else if (/^o\d+$/.test(firstTokenLower) === true)
    {
      formattedParts.push(firstTokenLower);
      tokenIndex = 1;
    }

    for (; tokenIndex < tokens.length; tokenIndex++)
    {
      const token: string = tokens[tokenIndex];
      formattedParts.push(/^\d+(?:\.\d+)*$/.test(token) === true ? token : `${token[0].toUpperCase()}${token.slice(1)}`);
    }

    const displayName: string = formattedParts.join(" ");
    return snapshotDate !== undefined ? `${displayName} (${snapshotDate})` : displayName;
  }

  private supportsChatCompletionsToolCalling(modelId: string): boolean
  {
    const baseModelId: string = this.normalizeBaseModelId(modelId);
    return !UNSUPPORTED_CHAT_TOOL_PATTERNS.some(pattern => pattern.test(baseModelId));
  }

  private extractTagsFromToolCalls(
    message: ChatCompletionMessage | undefined,
    candidateTagsSet: ReadonlySet<string>
  ): string[] | undefined
  {
    for (const toolCall of message?.tool_calls ?? [])
    {
      if (toolCall.type === "function" && toolCall.function.name === SELECT_TAGS_NAME)
      {
        const parsedTags: string[] | undefined = this.parseTagsJson(toolCall.function.arguments, candidateTagsSet);
        if (parsedTags !== undefined)
        {
          return parsedTags;
        }
      }
    }
    return undefined;
  }

  private parseTagsJson(jsonText: string, candidateTagsSet: ReadonlySet<string>): string[] | undefined
  {
    try
    {
      const parsed = JSON.parse(jsonText) as { readonly tags?: unknown };
      if (Array.isArray(parsed?.tags) === true)
      {
        return parsed.tags.filter((tag): tag is string => typeof tag === "string" && candidateTagsSet.has(tag));
      }
    }
    catch
    {
      // We ignore parse failures so the caller can fall back to alternative parsing
    }
    return undefined;
  }

  private parseCandidateTagsFromText(
    text: string,
    candidateTags: readonly string[],
    candidateTagsSet: ReadonlySet<string>
  ): string[]
  {
    const jsonMatch: RegExpMatchArray | null = text.match(/\{[\s\S]*}/);
    if (jsonMatch !== null)
    {
      const parsedTags: string[] | undefined = this.parseTagsJson(jsonMatch[0], candidateTagsSet);
      if (parsedTags !== undefined)
      {
        return parsedTags;
      }
    }

    return candidateTags.filter(candidateTag =>
    {
      const escapedTag: string = candidateTag.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
      return new RegExp(`\\b${escapedTag}\\b`, "i").test(text);
    });
  }

  private extractTextFromMessage(message: ChatCompletionMessage | undefined): string
  {
    const content: unknown = message?.content;
    if (typeof content === "string")
    {
      return content.trim();
    }
    if (Array.isArray(content) === true)
    {
      return content
        .filter((part): part is { readonly text: string } => typeof part === "object" && part !== null && typeof (part as { text?: unknown }).text === "string")
        .map(part => part.text)
        .join("\n")
        .trim();
    }
    return "";
  }

  private createOpenAiError(error: unknown, prefix?: string): OpenAiError
  {
    if (error instanceof OpenAiError)
    {
      return prefix !== undefined ? new OpenAiError(`${prefix}: ${error.message}`, error) : error;
    }

    let status: number | undefined;
    let code: GenerationErrorCode = GenerationErrorCode.ProviderError;
    let message: string;

    if (error instanceof APIError || (typeof error === "object" && error !== null && "status" in error))
    {
      const apiError = error as APIError;
      status = apiError.status;
      const apiErrorBody = apiError.error as { readonly message?: string; readonly code?: string } | undefined;
      const apiErrorCode: string | undefined = typeof apiError.code === "string" ? apiError.code : apiErrorBody?.code;
      const isAuthenticationFailure: boolean = status === 401 || error instanceof AuthenticationError;
      const isPermissionFailure: boolean = status === 403;
      const isQuotaExceeded: boolean = status === 429 || error instanceof RateLimitError;
      const isContentBlocked: boolean = apiErrorCode !== undefined && CONTENT_BLOCKING_ERROR_CODES.has(apiErrorCode) === true;
      const apiErrorMessage: string | undefined = apiErrorBody?.message;

      if (isAuthenticationFailure === true)
      {
        code = GenerationErrorCode.Authentication;
        message = "The OpenAI API key is invalid";
      }
      else if (isPermissionFailure === true)
      {
        code = GenerationErrorCode.Authentication;
        message = typeof apiErrorMessage === "string" && apiErrorMessage.length > 0 ? apiErrorMessage : "The OpenAI API key is not authorized";
      }
      else if (isQuotaExceeded === true)
      {
        code = GenerationErrorCode.Quota;
        message = "The OpenAI API quota or rate limit has been exceeded";
      }
      else
      {
        if (isContentBlocked === true)
        {
          code = GenerationErrorCode.SafetyFilter;
        }
        else if (status === 400)
        {
          code = GenerationErrorCode.InvalidParameters;
        }
        else if (status === 408 || status === 504)
        {
          code = GenerationErrorCode.Timeout;
        }
        message = typeof apiErrorMessage === "string" && apiErrorMessage.length > 0 ? apiErrorMessage : apiError.message;
      }
    }
    else if (error instanceof Error)
    {
      if (error.name === "AbortError")
      {
        code = GenerationErrorCode.Cancelled;
      }
      message = error.message;
    }
    else
    {
      message = String(error);
    }

    return new OpenAiError(
      prefix !== undefined ? `${prefix}: ${message}` : message,
      { code, status, cause: error }
    );
  }

}
