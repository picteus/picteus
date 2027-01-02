import {
  ApiError,
  type ContentListUnion,
  FinishReason,
  type GenerateContentConfig,
  GenerateContentResponse,
  GoogleGenAI,
  type PartUnion,
  Type
} from "@google/genai";

import { type AiModel, AiModelModality, GenerationErrorCode, Helper } from "@picteus/extension-sdk";


// Lists the finish reasons indicating that Gemini withheld the generated content
const CONTENT_BLOCKING_FINISH_REASONS: ReadonlySet<FinishReason> = new Set<FinishReason>(
  [
    FinishReason.SAFETY,
    FinishReason.IMAGE_SAFETY,
    FinishReason.PROHIBITED_CONTENT,
    FinishReason.IMAGE_PROHIBITED_CONTENT,
    FinishReason.BLOCKLIST,
    FinishReason.SPII,
    FinishReason.RECITATION
  ]
);

const MODEL_ID_PREFIX = "models/";

// Lists substrings excluded from vision-capable chat/tagging models
const VISION_EXCLUDED_PATTERNS: readonly string[] = [
  "embedding",
  "aqa",
  "imagen"
];

// Lists model identifier prefixes eligible for vision-capable chat and tagging
const VISION_MATCHING_PREFIXES: readonly string[] = [
  "gemini-1.5",
  "gemini-2.0",
  "gemini-2.5",
  "gemini-3",
  "gemini-pro",
  "gemini-flash"
];

const BLOCKED_API_KEY_REASONS: ReadonlySet<string> = new Set<string>(
  [
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_IP_ADDRESS_BLOCKED"
  ]
);


export interface ReferenceImage
{

  readonly data: string;
  readonly mimeType?: string;

}

export interface GeneratedImage extends ReferenceImage
{

  readonly mimeType: string;
  readonly displayName?: string;

}

export interface GenerateImageOptions
{

  readonly model: string;
  readonly prompt: string;
  readonly aspectRatio: string;
  readonly referenceImages: readonly ReferenceImage[];
  readonly signal: AbortSignal;

}

export interface BaseVisionRequestOptions
{

  readonly model: string;
  readonly imageBase64: string;
  readonly maximumTokens?: number;

}

export interface ChatRequestOptions extends BaseVisionRequestOptions
{

  readonly prompt: string;

}

export interface TagExtractionOptions extends BaseVisionRequestOptions
{

  readonly tags: string[];
  readonly promptTemplate: string;

}

export interface BaseExecutionResult
{

  readonly durationInMilliseconds: number;

}

export interface TokenUsage
{

  readonly inputTokens?: number;
  readonly outputTokens?: number;

}

export interface GenerateImageResult extends BaseExecutionResult, TokenUsage
{

  readonly images: GeneratedImage[];

}

export interface BaseModelResponseResult extends BaseExecutionResult
{

  readonly model: string;

}

export interface ChatResponseResult extends BaseModelResponseResult, TokenUsage
{

  readonly content: string;

}

export interface TagExtractionResult extends BaseModelResponseResult
{

  readonly tags: string[];

}

export type GeminiAiModel = Omit<AiModel, "specifications"> & {
  readonly inputTokenLimit?: number;
};

export interface GeminiApiHealth
{

  readonly isReady: boolean;
  readonly isApiKeyInvalid: boolean;
  readonly details?: string;

}

export interface GeminiErrorOptions
{

  readonly code?: GenerationErrorCode;
  readonly status?: number;
  readonly cause?: unknown;

}

export class GeminiError extends Error
{

  public readonly code: GenerationErrorCode;

  public readonly status?: number;

  constructor(message: string, options?: GeminiErrorOptions)
  {
    super(message);
    this.name = "GeminiError";
    this.code = options?.code ?? GenerationErrorCode.ProviderError;
    this.status = options?.status;
    this.cause = options?.cause;
  }

}

export class GeminiClient
{

  private readonly googleGenAI: GoogleGenAI;

  constructor(apiKey: string)
  {
    this.googleGenAI = new GoogleGenAI({ apiKey });
  }

  public async checkHealth(timeoutInMilliseconds: number = 5_000): Promise<GeminiApiHealth>
  {
    try
    {
      await this.googleGenAI.models.list(
        {
          config:
            {
              pageSize: 1,
              abortSignal: AbortSignal.timeout(timeoutInMilliseconds)
            }
        }
      );
      return {
        isReady: true,
        isApiKeyInvalid: false
      };
    }
    catch (error: unknown)
    {
      const geminiError = this.createGeminiError(error);
      return {
        isReady: false,
        isApiKeyInvalid: geminiError.code === GenerationErrorCode.Authentication,
        details: geminiError.message
      };
    }
  }

  public async getAvailableModels(): Promise<GeminiAiModel[]>
  {
    try
    {
      const modelsPager = await this.googleGenAI.models.list();
      const retrievedModels: GeminiAiModel[] = [];

      for await (const modelInfo of modelsPager)
      {
        if (typeof modelInfo.name === "string")
        {
          const cleanId: string = this.sanitizeModelId(modelInfo.name);
          const isImageGeneration: boolean = this.isImageGenerationModel(cleanId);
          if (isImageGeneration === true || this.isVisionCapableModel(cleanId) === true)
          {
            const inputTokenLimit: number | undefined = typeof modelInfo.inputTokenLimit === "number" && modelInfo.inputTokenLimit > 0
              ? modelInfo.inputTokenLimit
              : undefined;
            retrievedModels.push(
              {
                technicalId: cleanId,
                name: modelInfo.description !== undefined ? (modelInfo.description.endsWith(".") ? modelInfo.description.substring(0, modelInfo.description.length - 1) : modelInfo.description) : (modelInfo.displayName ?? cleanId),
                comment: modelInfo.description ?? (isImageGeneration === true ? `Google Gemini image generation model (${cleanId})` : `Google Gemini model (${cleanId})`),
                modalities: isImageGeneration === true
                  ? [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
                  : [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ],
                ...(inputTokenLimit === undefined ? {} : { inputTokenLimit })
              }
            );
          }
        }
      }

      return retrievedModels;
    }
    catch (error: unknown)
    {
      throw this.createGeminiError(error, "Failed to retrieve available models from the Gemini API");
    }
  }

  public async generateChatCompletion(options: ChatRequestOptions): Promise<ChatResponseResult>
  {
    const timestampInMilliseconds: number = Date.now();
    const response = await this.generateContent(
      options.model,
      this.createVisionContents(options.imageBase64, options.prompt),
      { maxOutputTokens: options.maximumTokens },
      "The request to the Gemini API failed"
    );

    return {
      content: this.extractTextFromResponse(response),
      durationInMilliseconds: Date.now() - timestampInMilliseconds,
      model: options.model,
      inputTokens: response.usageMetadata?.promptTokenCount,
      outputTokens: response.usageMetadata?.candidatesTokenCount
    };
  }

  public async extractTags(options: TagExtractionOptions): Promise<TagExtractionResult>
  {
    const timestampInMilliseconds: number = Date.now();
    const promptText: string = options.promptTemplate.replace(Helper.TAGS_PLACEHOLDER, options.tags.join(", "));
    const candidateTagsSet: Set<string> = new Set<string>(options.tags);

    // We attempt structured JSON schema extraction first
    try
    {
      const response = await this.generateContent(
        options.model,
        this.createVisionContents(options.imageBase64, promptText),
        {
          maxOutputTokens: options.maximumTokens,
          responseMimeType: "application/json",
          responseSchema:
            {
              type: Type.OBJECT,
              properties:
                {
                  tags:
                    {
                      type: Type.ARRAY,
                      items:
                        {
                          type: Type.STRING,
                          enum: options.tags
                        },
                      description: "The list of selected tags that apply to the image."
                    }
                },
              required: [ "tags" ]
            }
        }
      );

      const text: string = this.extractTextFromResponse(response);
      if (text.length > 0)
      {
        const matchedTags: string[] | undefined = this.parseTagsJson(text, candidateTagsSet);
        if (matchedTags !== undefined)
        {
          return {
            tags: matchedTags,
            durationInMilliseconds: Date.now() - timestampInMilliseconds,
            model: options.model
          };
        }
      }
    }
    catch (error: unknown)
    {
      const geminiError = this.createGeminiError(error);
      if (geminiError.code === GenerationErrorCode.Authentication || geminiError.code === GenerationErrorCode.Quota)
      {
        throw geminiError;
      }
      // We fall back to prompt-based extraction below
    }

    const fallbackPrompt: string = `${promptText}\n\nReturn ONLY a JSON object in the exact format: {"tags": ["tag1", "tag2"]} containing only matching tags from the candidate list.`;
    const fallbackResponse = await this.generateContent(
      options.model,
      this.createVisionContents(options.imageBase64, fallbackPrompt),
      { maxOutputTokens: options.maximumTokens },
      "The request to the Gemini API failed"
    );

    const tags: string[] = this.parseMatchedTags(this.extractTextFromResponse(fallbackResponse), options.tags, candidateTagsSet);

    return {
      tags,
      durationInMilliseconds: Date.now() - timestampInMilliseconds,
      model: options.model
    };
  }

  public async generateImage(options: GenerateImageOptions): Promise<GenerateImageResult>
  {
    const timestampInMilliseconds: number = Date.now();
    const contents: PartUnion[] = [ { text: options.prompt } ];
    for (const referenceImage of options.referenceImages)
    {
      contents.push(
        {
          inlineData:
            {
              mimeType: referenceImage.mimeType ?? "image/png",
              data: referenceImage.data
            }
        }
      );
    }

    const response = await this.generateContent(
      options.model,
      contents as ContentListUnion,
      {
        candidateCount: 1,
        imageConfig: { aspectRatio: options.aspectRatio },
        abortSignal: options.signal
      }
    );

    const durationInMilliseconds: number = Date.now() - timestampInMilliseconds;
    const images: GeneratedImage[] = [];
    const textParts: string[] = [];
    for (const part of response.candidates?.[0]?.content?.parts ?? [])
    {
      if (typeof part.text === "string" && part.text.length > 0)
      {
        textParts.push(part.text);
      }
      else if (part.inlineData !== undefined && typeof part.inlineData.data === "string")
      {
        images.push(
          {
            data: part.inlineData.data,
            mimeType: part.inlineData.mimeType ?? "image/png",
            displayName: part.inlineData.displayName
          }
        );
      }
    }

    if (images.length === 0)
    {
      throw this.createMissingImageError(response, textParts);
    }

    return {
      images,
      durationInMilliseconds,
      inputTokens: response.usageMetadata?.promptTokenCount,
      outputTokens: response.usageMetadata?.candidatesTokenCount
    };
  }

  public isImageGenerationModel(modelId: string): boolean
  {
    const cleanId: string = this.sanitizeModelId(modelId.toLowerCase());
    return (cleanId.startsWith("gemini") === true && cleanId.includes("-image") === true) || cleanId.includes("nano-banana") === true;
  }

  public isVisionCapableModel(modelId: string): boolean
  {
    const cleanId: string = this.sanitizeModelId(modelId.toLowerCase());
    const hasExcludedPattern: boolean = VISION_EXCLUDED_PATTERNS.some(pattern => cleanId.includes(pattern) === true);

    if (hasExcludedPattern === true || this.isImageGenerationModel(cleanId) === true)
    {
      return false;
    }

    return VISION_MATCHING_PREFIXES.some(prefix => cleanId.startsWith(prefix) === true);
  }

  private async generateContent(
    model: string,
    contents: ContentListUnion,
    config: GenerateContentConfig,
    errorPrefix?: string
  ): Promise<GenerateContentResponse>
  {
    try
    {
      return await this.googleGenAI.models.generateContent({ model, contents, config });
    }
    catch (error: unknown)
    {
      throw this.createGeminiError(error, errorPrefix);
    }
  }

  private createVisionContents(imageBase64: string, prompt: string): ContentListUnion
  {
    return [
      {
        inlineData:
          {
            mimeType: "image/jpeg",
            data: imageBase64
          }
      },
      {
        text: prompt
      }
    ];
  }

  private createMissingImageError(response: GenerateContentResponse, textParts: string[]): GeminiError
  {
    const blockReason = response.promptFeedback?.blockReason;
    const finishReason = response.candidates?.[0]?.finishReason;
    const isContentBlocked: boolean = blockReason !== undefined || (finishReason !== undefined && CONTENT_BLOCKING_FINISH_REASONS.has(finishReason) === true);
    const reason: string | undefined = blockReason ?? finishReason;
    const reasonSuffix: string = reason === undefined ? "" : ` (reason: '${reason}')`;
    const textSuffix: string = textParts.length === 0 ? "" : `: ${textParts.join(" ")}`;
    return new GeminiError(
      `Gemini did not return any image${reasonSuffix}${textSuffix}`,
      { code: isContentBlocked === true ? GenerationErrorCode.SafetyFilter : GenerationErrorCode.ProviderError }
    );
  }

  private extractTextFromResponse(response: GenerateContentResponse): string
  {
    if (typeof response.text === "string" && response.text.length > 0)
    {
      return response.text.trim();
    }

    const parts = response.candidates?.[0]?.content?.parts;
    if (parts !== undefined)
    {
      const textBlocks: string[] = [];
      for (const part of parts)
      {
        if (typeof part.text === "string" && part.text.length > 0)
        {
          textBlocks.push(part.text);
        }
      }
      return textBlocks.join("\n").trim();
    }

    return "";
  }

  private parseTagsJson(jsonText: string, candidateTagsSet: ReadonlySet<string>): string[] | undefined
  {
    try
    {
      const parsedJson = JSON.parse(jsonText) as { readonly tags?: unknown };
      if (Array.isArray(parsedJson?.tags) === true)
      {
        return parsedJson.tags.filter((tag): tag is string => typeof tag === "string" && candidateTagsSet.has(tag) === true);
      }
    }
    catch
    {
      // We ignore parse failures so the caller can fall back to token matching
    }
    return undefined;
  }

  private parseMatchedTags(text: string, candidateTags: readonly string[], candidateTagsSet: ReadonlySet<string>): string[]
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
      return new RegExp(`\\b${escapedTag}\\b`, "i").test(text) === true;
    });
  }

  private sanitizeModelId(modelId: string): string
  {
    if (modelId.startsWith(MODEL_ID_PREFIX) === true)
    {
      return modelId.slice(MODEL_ID_PREFIX.length);
    }
    return modelId;
  }

  private createGeminiError(error: unknown, prefix?: string): GeminiError
  {
    if (error instanceof GeminiError)
    {
      return prefix !== undefined ? new GeminiError(`${prefix}: ${error.message}`, error) : error;
    }

    let status: number | undefined;
    let code: GenerationErrorCode = GenerationErrorCode.ProviderError;
    let message: string;

    if (error instanceof ApiError || (typeof error === "object" && error !== null && "status" in error))
    {
      const apiError = error as ApiError;
      status = apiError.status;
      if (status === 401 || status === 403)
      {
        code = GenerationErrorCode.Authentication;
      }
      else if (status === 429)
      {
        code = GenerationErrorCode.Quota;
      }
      else if (status === 400)
      {
        code = GenerationErrorCode.InvalidParameters;
      }
      else if (status === 408 || status === 504)
      {
        code = GenerationErrorCode.Timeout;
      }
      let subtitle: string = apiError.message;

      try
      {
        const jsonError = JSON.parse(apiError.message)?.error;
        if (typeof jsonError?.message === "string" && jsonError.message.length > 0)
        {
          subtitle = jsonError.message;
        }

        const details = jsonError?.details;
        if (Array.isArray(details) === true)
        {
          const hasInvalidApiKeyReason: boolean = details.some((detail: {
            readonly reason?: string
          }) => detail.reason === "API_KEY_INVALID");
          const hasBlockedApiKeyReason: boolean = details.some((detail: {
            readonly reason?: string
          }) => detail.reason !== undefined && BLOCKED_API_KEY_REASONS.has(detail.reason) === true);

          if (hasInvalidApiKeyReason === true)
          {
            code = GenerationErrorCode.Authentication;
            subtitle = "The Google Gemini API key is invalid.";
          }
          else if (hasBlockedApiKeyReason === true)
          {
            code = GenerationErrorCode.Authentication;
          }
        }
      }
      catch
      {
        // We keep the default message
      }

      message = subtitle;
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

    return new GeminiError(
      prefix !== undefined ? `${prefix}: ${message}` : message,
      { code, status, cause: error }
    );
  }

}
