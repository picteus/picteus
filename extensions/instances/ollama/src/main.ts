import {
  AiModelModality,
  Communicator,
  type ComputeImageCaption,
  type ComputeImageEligibleTags,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  ImageResizeRender,
  type Information,
  PicteusExtension,
  type SettingsValue,
  SetupReason,
  type Versions
} from "@picteus/extension-sdk";

import { OllamaClient } from "./ollamaClient.js";


class OllamaExtension extends PicteusExtension
{

  private ollamaUrl?: string;

  private ollamaClient?: OllamaClient;

  private readonly pulledModels = new Set<string>();

  protected async onUpgrade(_communicator: Communicator, versions: Versions): Promise<void>
  {
    if (versions.current === "0.5.0")
    {
      await this.getExtensionApi().extensionResetSettings({ id: this.extensionId });
    }
  }

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousOllamaUrl: string | undefined = this.ollamaUrl;
    this.ollamaUrl = value["ollamaUrl"];
    this.ollamaClient = this.ollamaUrl === undefined ? undefined : new OllamaClient(this.ollamaUrl);

    await this.onAssess(communicator, value);

    if (reason === SetupReason.Settings && this.ollamaUrl !== previousOllamaUrl)
    {
      if (this.ollamaClient !== undefined)
      {
        await this.onDeclareAiModels(communicator, value);
      }
      else
      {
        await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId });
      }
    }
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    if (this.ollamaClient === undefined)
    {
      return;
    }

    const health = await this.ollamaClient.checkHealth();
    if (health.isReady === false)
    {
      await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId });
      return;
    }

    try
    {
      const details = await this.ollamaClient.getAvailableModelDetails();
      await this.getExtensionApi().extensionSetAiModels(
        {
          id: this.extensionId,
          aiModel: details.map((detail) => ({
            technicalId: detail.id,
            name: detail.name,
            comment: detail.comment,
            modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
          }))
        }
      );
      await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId, key: "aiModels" });
    }
    catch (error: unknown)
    {
      await this.getExtensionApi().extensionAddDiagnostics({
        id: this.extensionId,
        keyedDiagnostic: [
          {
            key: "aiModels",
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "AI models declaration failure",
            explanation: `Failed to retrieve available models from the Ollama server at '${this.ollamaClient.baseUrl}'. Reason: ${error instanceof Error ? error.message : String(error)}`
          }
        ]
      });
    }
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const ollamaUrl: string | undefined = value["ollamaUrl"];

    const diagnostics: Diagnostic[] = [];
    if (ollamaUrl === undefined)
    {
      const missingConfigurationDiagnostic: Diagnostic =
        {
          severity: DiagnosticSeverity.Warning,
          concern: DiagnosticConcern.Configuration,
          title: "Ollama extension is not configured",
          explanation: "The Ollama server URL is missing.",
          action: "Configure the extension settings."
        };
      diagnostics.push(missingConfigurationDiagnostic);
    }

    let information: Information | undefined = undefined;
    if (this.ollamaClient !== undefined)
    {
      const health = await this.ollamaClient.checkHealth();

      if (health.isReady === true)
      {
        const versionSuffix = health.version !== undefined && health.version.length > 0 ? ` (v${health.version})` : "";
        information = { content: `Connected to the **Ollama** server${versionSuffix} at \`${this.ollamaClient.baseUrl}\`.` };
      }
      else
      {
        const reasonSuffix = health.details !== undefined && health.details.length > 0 ? `. Reason: ${health.details}.` : ".";
        const unreachableDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "Ollama server is unreachable",
            explanation: `Cannot connect to the Ollama server at '${this.ollamaClient.baseUrl}'${reasonSuffix}`,
            action: "Ensure the Ollama server is running and verify the URL in the extension settings."
          };
        diagnostics.push(unreachableDiagnostic);
      }
    }

    await this.getExtensionApi().extensionSetReport(
      {
        id: this.extensionId,
        report:
          {
            information,
            diagnostics
          }
      }
    );
  }

  protected async onComputeImageEligibleTags(communicator: Communicator, imageId: string, eligibleTags: ComputeImageEligibleTags[]): Promise<void>
  {
    if (await this.verifyOllamaServer(communicator, false) === false)
    {
      return;
    }

    const imagePngBytes = await this.downloadImageAsPng(imageId);
    const collectedTags: string[] = [];
    let hasComputedSuccessfully = false;

    for (const eligibleTag of eligibleTags)
    {
      const model: string = eligibleTag.aiModel.technicalId;
      const isModelLoaded = await this.ensureOllamaModels(communicator, [ model ], false);
      if (isModelLoaded === true)
      {
        communicator.sendLog(`Evaluating image against ${eligibleTag.tags.length} candidate tag(s) using model '${model}'…`, "info");
        const result = await this.ollamaClient.extractTags(
          {
            model: model,
            promptTemplate: eligibleTag.question,
            tags: eligibleTag.tags,
            imagePngBytes
          }
        );

        hasComputedSuccessfully = true;
        communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. Selected ${result.tags.length} tag(s): [${result.tags.join(", ")}]`, "info");
        collectedTags.push(...result.tags);
      }
    }

    if (hasComputedSuccessfully === true)
    {
      const uniqueTags = Array.from(new Set<string>(collectedTags));
      await this.getImageApi().imageSetTags(
        {
          id: imageId,
          extensionId: this.extensionId,
          requestBody: uniqueTags
        }
      );
    }
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if (await this.verifyOllamaServer(communicator, false) === false)
    {
      return;
    }

    const imagePngBytes = await this.downloadImageAsPng(imageId);
    const generatedFeatures: Array<{ name: string; value: string }> = [];

    for (const caption of captions)
    {
      const model = caption.aiModel.technicalId;
      const question = caption.question;
      const isModelLoaded = await this.ensureOllamaModels(communicator, [ model ], false);
      if (isModelLoaded === true)
      {
        communicator.sendLog(`Generating caption for image using model '${model}'…`, "info");
        const result = await this.ollamaClient.generateChatCompletion(
          {
            model,
            prompt: question,
            imagePngBytes
          }
        );
        communicator.sendLog(`The generated caption took ${result.durationInMilliseconds} ms and returned the response '${result.content}'`, "debug");
        generatedFeatures.push({ name: model, value: result.content });
      }
      else
      {
        communicator.sendLog(`Skipping caption generation: model '${model}' is not available on the Ollama server`, "warn");
      }
    }

    await this.getImageApi().imageEnsureFeatures({
        id: imageId,
        extensionId: this.extensionId,
        imageFeature: generatedFeatures.map((feature) =>
          {
            return {
              type: ImageFeatureType.Caption,
              format: ImageFeatureFormat.String,
              name: feature.name,
              value: feature.value
            };
          }
        )
      }
    );
  }

  private async verifyOllamaServer(communicator: Communicator | undefined, isStartup: boolean): Promise<boolean>
  {
    if (this.ollamaClient === undefined)
    {
      return false;
    }

    if (isStartup === true)
    {
      communicator.sendLog(`Verifying Ollama server connectivity at '${this.ollamaClient.baseUrl}'…`, "debug");
    }

    const health = await this.ollamaClient.checkHealth();
    if (health.isReady === true)
    {
      communicator.sendLog(`Ollama server v${health.version ?? "unknown"} is running`, "debug");
      return true;
    }

    communicator.sendLog(`The Ollama server is not running properly. Reason: '${health.details ?? "unreachable"}'`, "warn");
    return false;
  }

  private async ensureOllamaModels(communicator: Communicator, models: string[], force: boolean): Promise<boolean>
  {
    if (this.ollamaClient === undefined)
    {
      return false;
    }

    if (force === true)
    {
      this.pulledModels.clear();
    }

    for (const model of models)
    {
      if (this.pulledModels.has(model) === false)
      {
        communicator.sendLog(`Pulling the Ollama '${model}' model if necessary`, "info");
        try
        {
          await this.ollamaClient.pullModel(model);
          this.pulledModels.add(model);
          communicator.sendLog(`The Ollama server has the '${model}' model`, "debug");
        }
        catch (error: unknown)
        {
          this.pulledModels.delete(model);
          const reason = error instanceof Error ? error.message : String(error);
          communicator.sendLog(`The request to the Ollama server to pull the '${model}' model failed. Reason: '${reason}'`, "error");
        }
      }
    }

    return models.filter((model) => this.pulledModels.has(model) === true).length === models.length;
  }

  private async downloadImageAsPng(imageId: string): Promise<Uint8Array>
  {
    const blob: Blob = await this.getImageApi().imageDownload(
      {
        id: imageId,
        format: ImageFormat.Png,
        width: 1_024,
        height: 1_024,
        resizeRender: ImageResizeRender.Outbox,
        stripMetadata: true
      }
    );
    return new Uint8Array(await blob.arrayBuffer());
  }

}

new OllamaExtension().run().catch(
  (error: unknown) =>
  {
    console.error(error);
    throw error;
  }
);
