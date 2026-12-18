import {
  AiModelModality,
  Communicator,
  type ComputeImageCaption,
  type ComputeImageEligibleTags,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  ExtensionDiagnosticKey,
  GenerationError,
  GenerationErrorCode,
  type ImageGenerationContext,
  type ImageGenerationRequest,
  type ImageGenerationResult,
  type Information,
  PicteusError,
  PicteusExtension,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import { OpenAiClient, OpenAiError } from "./openAiClient.js";
import { OpenAiImageGenerator } from "./openAiImageGenerator.js";
import { OpenAiVisionEnricher } from "./openAiVisionEnricher.js";


class OpenAiExtension extends PicteusExtension
{

  private static readonly providerName = "OpenAI";

  private readonly providerImageGenerator: OpenAiImageGenerator = new OpenAiImageGenerator(this.getApiHelper());

  private readonly providerVisionEnricher: OpenAiVisionEnricher = new OpenAiVisionEnricher(this.getApiHelper());

  private providerApiKey?: string;

  private maximumTokens?: number;

  private providerClient?: OpenAiClient;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousApiKey: string | undefined = this.providerApiKey;
    this.providerApiKey = value["apiKey"];
    this.maximumTokens = value["maximumTokens"];
    this.providerClient = this.providerApiKey === undefined ? undefined : new OpenAiClient(this.providerApiKey);

    await this.onAssess(communicator, value);

    if (reason === SetupReason.Start)
    {
      await this.getApiHelper().repositories.ensureExtensionRepository();
    }

    if (reason === SetupReason.Settings && this.providerApiKey !== previousApiKey)
    {
      if (this.providerClient !== undefined)
      {
        await this.onDeclareAiModels(communicator, value);
      }
      else
      {
        await this.getApiHelper().extension.deleteDiagnostics(ExtensionDiagnosticKey.AiModels);
      }
    }
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    const client: OpenAiClient | undefined = this.providerClient;
    if (client === undefined)
    {
      return;
    }

    await this.getApiHelper().extension.declareAiModels(
      async () =>
      {
        const models = await client.getAvailableModels();
        return models.map(model =>
          model.modalities.includes(AiModelModality.ImageGeneration) === true
            ? { ...model, specifications: { imageGeneration: this.providerImageGenerator.computeSpecification() } }
            : model);
      },
      {
        classifyConcern: (error: unknown) =>
          error instanceof OpenAiError && error.code === GenerationErrorCode.Authentication
            ? DiagnosticConcern.Authentication
            : DiagnosticConcern.Connectivity,
        formatErrorExplanation: (error: unknown) =>
          `Failed to retrieve available models from the ${OpenAiExtension.providerName} API. Reason: ${PicteusError.extractMessage(error)}`
      }
    );
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const apiKey: string | undefined = value["apiKey"];
    const maximumTokens: number | undefined = value["maximumTokens"];

    const missingSettings: string[] = [];
    if (apiKey === undefined)
    {
      missingSettings.push(`${OpenAiExtension.providerName} API key`);
    }
    if (maximumTokens === undefined)
    {
      missingSettings.push("maximum tokens");
    }

    const diagnostics: Diagnostic[] = [];
    if (missingSettings.length > 0)
    {
      diagnostics.push(
        {
          severity: DiagnosticSeverity.Warning,
          concern: DiagnosticConcern.Configuration,
          title: `${OpenAiExtension.providerName} extension is not configured`,
          explanation: `The following required setting(s) are missing: ${missingSettings.join(", ")}.`,
          action: "Configure the extension settings."
        }
      );
    }

    function formatDiagnosticExplanation(baseMessage: string, details?: string): string
    {
      return details !== undefined && details.length > 0 ? `${baseMessage} Reason: ${details}` : baseMessage;
    }

    let information: Information | undefined = undefined;
    const openAiClient: OpenAiClient | undefined = this.providerClient ?? (apiKey !== undefined ? new OpenAiClient(apiKey) : undefined);
    if (openAiClient !== undefined)
    {
      const health = await openAiClient.checkHealth();
      if (health.isReady === true)
      {
        information = { content: `Connected to the **${OpenAiExtension.providerName}** API.` };
      }
      else if (health.isApiKeyInvalid === true)
      {
        diagnostics.push(
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Authentication,
            title: `${OpenAiExtension.providerName} API key is invalid`,
            explanation: formatDiagnosticExplanation(`The configured ${OpenAiExtension.providerName} API key was rejected by the ${OpenAiExtension.providerName} API.`, health.details),
            action: `Verify the ${OpenAiExtension.providerName} API key in the extension settings.`
          }
        );
      }
      else
      {
        diagnostics.push(
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: `${OpenAiExtension.providerName} API is unreachable`,
            explanation: formatDiagnosticExplanation(`Cannot connect to the ${OpenAiExtension.providerName} API.`, health.details),
            action: "Check your internet connection and try running the assessment again."
          }
        );
      }
    }

    await this.getApiHelper().extension.setReport(diagnostics, information);
  }

  protected async onComputeImageEligibleTags(communicator: Communicator, imageId: string, eligibleTags: ComputeImageEligibleTags[]): Promise<void>
  {
    if (this.providerClient === undefined)
    {
      return;
    }
    await this.providerVisionEnricher.computeEligibleTags(this.providerClient, communicator, imageId, eligibleTags, this.maximumTokens);
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if (this.providerClient === undefined)
    {
      return;
    }
    await this.providerVisionEnricher.computeCaptions(this.providerClient, communicator, imageId, captions, this.maximumTokens);
  }

  protected async onGenerateImage(_communicator: Communicator, request: ImageGenerationRequest, context: ImageGenerationContext): Promise<ImageGenerationResult>
  {
    return await this.providerImageGenerator.generateImage(this.getProviderClientOrThrow(), request, context);
  }

  private getProviderClientOrThrow(): OpenAiClient
  {
    if (this.providerClient === undefined)
    {
      throw new GenerationError(GenerationErrorCode.Authentication, `The ${OpenAiExtension.providerName} API key is not configured`);
    }
    return this.providerClient;
  }

}

new OpenAiExtension().run().catch((error: unknown) =>
{
  console.error(error);
  throw error;
});
