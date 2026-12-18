import { Buffer } from "node:buffer";
import * as fs from "node:fs";
import * as path from "node:path";

import AdmZip from "adm-zip";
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

import { GeminiClient, GeminiError } from "./geminiClient.js";
import { GeminiImageGenerator } from "./geminiImageGenerator.js";
import { GeminiVisionEnricher } from "./geminiVisionEnricher.js";


class GeminiExtension extends PicteusExtension
{

  private static readonly providerName = "Google Gemini";

  private readonly providerImageGenerator: GeminiImageGenerator = new GeminiImageGenerator(this.getApiHelper());

  private readonly providerVisionEnricher: GeminiVisionEnricher = new GeminiVisionEnricher(this.getApiHelper());

  private providerApiKey?: string;

  private maximumTokens?: number;

  private providerClient?: GeminiClient;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousApiKey: string | undefined = this.providerApiKey;
    this.providerApiKey = value["apiKey"];
    this.maximumTokens = value["maximumTokens"];
    this.providerClient = this.providerApiKey === undefined ? undefined : new GeminiClient(this.providerApiKey);

    await this.onAssess(communicator, value);

    if (reason === SetupReason.Start)
    {
      await this.getApiHelper().repositories.ensureExtensionRepository();
      try
      {
        await this.installChromeExtension();
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Could not install the Chrome extension. Reason: '${PicteusError.extractMessage(error)}'`, "error");
      }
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
    const client: GeminiClient | undefined = this.providerClient;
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
            ? { ...model, specifications: { imageGeneration: this.providerImageGenerator.computeSpecification(model.technicalId) } }
            : model);
      },
      {
        classifyConcern: (error: unknown) =>
          error instanceof GeminiError && error.code === GenerationErrorCode.Authentication
            ? DiagnosticConcern.Authentication
            : DiagnosticConcern.Connectivity,
        formatErrorExplanation: (error: unknown) =>
          `Failed to retrieve available models from the ${GeminiExtension.providerName} API. Reason: ${PicteusError.extractMessage(error)}`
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
      missingSettings.push(`${GeminiExtension.providerName} API key`);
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
          title: `${GeminiExtension.providerName} extension is not configured`,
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
    const geminiClient: GeminiClient | undefined = this.providerClient ?? (apiKey !== undefined ? new GeminiClient(apiKey) : undefined);
    if (geminiClient !== undefined)
    {
      const health = await geminiClient.checkHealth();
      if (health.isReady === true)
      {
        information = { content: `Connected to the **${GeminiExtension.providerName}** API.` };
      }
      else if (health.isApiKeyInvalid === true)
      {
        diagnostics.push(
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Authentication,
            title: `${GeminiExtension.providerName} API key is invalid`,
            explanation: formatDiagnosticExplanation(`The configured ${GeminiExtension.providerName} API key was rejected by the ${GeminiExtension.providerName} API.`, health.details),
            action: `Verify the ${GeminiExtension.providerName} API key in the extension settings.`
          }
        );
      }
      else
      {
        diagnostics.push(
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: `${GeminiExtension.providerName} API is unreachable`,
            explanation: formatDiagnosticExplanation(`Cannot connect to the ${GeminiExtension.providerName} API.`, health.details),
            action: "Check your internet connection and try running the assessment again."
          }
        );
      }
    }

    await this.getApiHelper().extension.setReport(diagnostics, information);
  }

  protected async onImageCreated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTags(imageId);
  }

  protected async onImageUpdated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTags(imageId);
  }

  protected async onComputeImageTags(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTags(imageId);
  }

  protected async onComputeImageEligibleTags(communicator: Communicator, imageId: string, eligibleTags: ComputeImageEligibleTags[]): Promise<void>
  {
    if (this.providerClient === undefined)
    {
      communicator.sendLog(`${GeminiExtension.providerName} API key is not configured: skipping eligible tags computation`, "warn");
      return;
    }
    await this.providerVisionEnricher.computeEligibleTags(this.providerClient, communicator, imageId, eligibleTags, this.maximumTokens);
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if (this.providerClient === undefined)
    {
      communicator.sendLog(`${GeminiExtension.providerName} API key is not configured: skipping image captions computation`, "warn");
      return;
    }
    await this.providerVisionEnricher.computeCaptions(this.providerClient, communicator, imageId, captions, this.maximumTokens);
  }

  protected async onGenerateImage(_communicator: Communicator, request: ImageGenerationRequest, context: ImageGenerationContext): Promise<ImageGenerationResult>
  {
    return await this.providerImageGenerator.generateImage(this.getProviderClientOrThrow(), request, context);
  }

  private async computeTags(imageId: string): Promise<void>
  {
    const imagesHelper = this.getApiHelper().images;
    const metadataJson = await imagesHelper.getMetadataJson(imageId);
    const hasMatchingSoftwareMetadata: boolean = metadataJson !== undefined
      && (metadataJson["Software"] === "Picasa" || metadataJson["Credit"] === "Made with Google AI");
    await imagesHelper.setSelfTag(imageId, hasMatchingSoftwareMetadata);
  }

  private getProviderClientOrThrow(): GeminiClient
  {
    if (this.providerClient === undefined)
    {
      throw new GenerationError(GenerationErrorCode.Authentication, `The ${GeminiExtension.providerName} API key is not configured`);
    }
    return this.providerClient;
  }

  private async installChromeExtension(): Promise<void>
  {
    const distributionDirectoryPath = path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "dist");
    const zipFileName = fs.readdirSync(distributionDirectoryPath).find(fileName => fileName.endsWith(".zip") === true);
    if (zipFileName === undefined)
    {
      return;
    }

    this.logger.debug("Repackaging the Chrome extension");
    const sourceZip = new AdmZip(fs.readFileSync(path.join(distributionDirectoryPath, zipFileName)));
    // We build a fresh archive because mutating entries in place causes AdmZip corruption
    const repackagedZip = new AdmZip();
    const entryPrefix = "package/";
    const manifestEntryName = `${entryPrefix}manifest.json`;

    for (const entry of sourceZip.getEntries())
    {
      if (entry.entryName !== manifestEntryName)
      {
        repackagedZip.addFile(entry.entryName.substring(entryPrefix.length), entry.getData(), entry.comment, entry.attr);
      }
    }

    const manifestEntry = sourceZip.getEntry(manifestEntryName);
    if (manifestEntry !== null)
    {
      const manifest = JSON.parse(manifestEntry.getData().toString("utf-8")) as {
        readonly action: { default_title: string }
      };
      manifest.action.default_title = JSON.stringify(
        {
          webServicesBaseUrl: this.webServicesBaseUrl,
          apiKey: this.apiKey
        }
      );
      repackagedZip.addFile(manifestEntryName.substring(entryPrefix.length), Buffer.from(JSON.stringify(manifest)));
    }

    const buffer: Buffer = await repackagedZip.toBufferPromise();
    const blob = new Blob([ new Uint8Array(buffer) ]);
    await this.getExtensionApi().extensionInstallChromeExtension(
      {
        id: this.extensionId,
        chromeExtensionName: "Picteus Gemini",
        body: blob
      }
    );
  }

}

new GeminiExtension().run().catch((error: unknown) =>
{
  console.error(error);
  throw error;
});
