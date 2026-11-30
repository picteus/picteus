import { Blob, Buffer } from "node:buffer";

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
  SetupReason
} from "@picteus/extension-sdk";

import { LlamaClient } from "./llamaClient.js";


class LlamaCppExtension extends PicteusExtension
{

  private llamaUrl?: string;

  private temperature?: number;

  private maximumTokens?: number;

  private llamaClient?: LlamaClient;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousLlamaUrl: string | undefined = this.llamaUrl;
    this.llamaUrl = value["llamaUrl"];
    this.temperature = value["temperature"];
    this.maximumTokens = value["maximumTokens"];
    this.llamaClient = this.llamaUrl === undefined ? undefined : new LlamaClient(this.llamaUrl);
    await this.onAssess(communicator, value);

    if (reason === SetupReason.Settings && this.llamaUrl !== previousLlamaUrl)
    {
      if (this.llamaClient !== undefined)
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
    if (this.llamaClient === undefined)
    {
      return;
    }

    const health = await this.llamaClient.checkHealth();
    if (health.isReady === false)
    {
      await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId });
      return;
    }

    try
    {
      const details = await this.llamaClient.getAllModelDetails(true);
      await this.getExtensionApi().extensionSetAiModels({
        id: this.extensionId,
        aiModel: details.map((detail) => ({
          technicalId: detail.id,
          name: detail.name,
          comment: detail.comment,
          modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
        }))
      });
      await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId});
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
            explanation: `Failed to retrieve available models from the llama.cpp server at '${this.llamaClient.baseUrl}'. Reason: ${error instanceof Error ? error.message : String(error)}`
          }
        ]
      });
    }
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const llamaUrl: string | undefined = value["llamaUrl"];
    const temperature: number | undefined = value["temperature"];
    const maximumTokens: number | undefined = value["maximumTokens"];

    const missingSettings: string[] = [];
    if (llamaUrl === undefined)
    {
      missingSettings.push("llama.cpp URL");
    }
    if (temperature === undefined)
    {
      missingSettings.push("temperature");
    }
    if (maximumTokens === undefined)
    {
      missingSettings.push("maximum tokens");
    }

    const diagnostics: Diagnostic[] = [];
    if (missingSettings.length > 0)
    {
      const missingConfigurationDiagnostic: Diagnostic =
        {
          severity: DiagnosticSeverity.Warning,
          concern: DiagnosticConcern.Configuration,
          title: "llama.cpp extension is not configured",
          explanation: `The following required setting(s) are missing: ${missingSettings.join(", ")}.`,
          action: "Configure the extension settings."
        };
      diagnostics.push(missingConfigurationDiagnostic);
    }

    let information: Information | undefined = undefined;
    if (this.llamaClient !== undefined)
    {
      const health = await this.llamaClient.checkHealth();

      if (health.isReady === true)
      {
        information = { content: `Connected to the **llama.cpp** server at \`${this.llamaClient.baseUrl}\`.` };
      }
      else if (health.isReachable === true)
      {
        if (health.status === "loading model" || health.status === "HTTP 503")
        {
          const loadingDiagnostic: Diagnostic =
            {
              severity: DiagnosticSeverity.Warning,
              concern: DiagnosticConcern.Runtime,
              title: "llama.cpp server is loading a model",
              explanation: `The llama.cpp server at '${this.llamaClient.baseUrl}' is reachable, but it is currently loading model weights into memory.`,
              action: "Wait for the model to finish loading and run the assessment again."
            };
          diagnostics.push(loadingDiagnostic);
        }
        else
        {
          const statusDetails = health.details !== undefined && health.details.length > 0 ? ` (${health.details})` : "";
          const notReadyDiagnostic: Diagnostic =
            {
              severity: DiagnosticSeverity.Error,
              concern: DiagnosticConcern.Connectivity,
              title: "llama.cpp server is not ready",
              explanation: `The llama.cpp server at '${this.llamaClient.baseUrl}' responded with status '${health.status}'${statusDetails}.`,
              action: "Verify that a llama.cpp server is running at the configured URL."
            };
          diagnostics.push(notReadyDiagnostic);
        }
      }
      else
      {
        const reasonSuffix = health.details !== undefined && health.details.length > 0 ? `. Reason: ${health.details}.` : ".";
        const unreachableDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "llama.cpp server is unreachable",
            explanation: `Cannot connect to the llama.cpp server at '${this.llamaClient.baseUrl}'${reasonSuffix}`,
            action: "Ensure the llama.cpp server is running and verify the URL in the extension settings."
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
    if ((await this.verifyLlamaServer(communicator, false)) === false)
    {
      return;
    }

    const imageBase64 = await this.downloadImageAsBase64Jpeg(imageId);
    const collectedTags: string[] = [];
    let hasComputedSuccessfully = false;

    for (const eligibleTag of eligibleTags)
    {
      const model = eligibleTag.aiModel.technicalId;
      const isModelLoaded = await this.llamaClient.ensureModel(model, {
        communicator
      });
      if (isModelLoaded === true)
      {
        communicator.sendLog(`Evaluating image against ${eligibleTag.tags.length} candidate tag(s) using model '${model}'…`, "info");
        const result = await this.llamaClient.extractTagsWithSchema({
          model: model,
          imageBase64: imageBase64,
          tags: eligibleTag.tags,
          promptTemplate: eligibleTag.question
        });
        hasComputedSuccessfully = true;
        if (result.tags.length > 0)
        {
          communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. Selected ${result.tags.length} tag(s): [${result.tags.join(", ")}]`, "info");
          collectedTags.push(...result.tags);
        }
        else
        {
          communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. No candidate tags matched the image content.`, "info");
        }
      }
    }

    if (hasComputedSuccessfully === true)
    {
      const uniqueTags = Array.from(new Set(collectedTags));
      await this.getImageApi().imageSetTags({
        id: imageId,
        extensionId: this.extensionId,
        requestBody: uniqueTags
      });
    }
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if ((await this.verifyLlamaServer(communicator, false)) === false)
    {
      return;
    }

    const imageBase64 = await this.downloadImageAsBase64Jpeg(imageId);
    const generatedFeatures: { name: string; value: string }[] = [];

    for (const caption of captions)
    {
      const model = caption.aiModel.technicalId;
      const isModelLoaded = await this.llamaClient.ensureModel(model, {
        communicator
      });
      if (isModelLoaded === true)
      {
        communicator.sendLog(`Generating caption for image using model '${model}'…`, "info");
        const result = await this.llamaClient.generateChatCompletion({
          model,
          prompt: caption.question,
          imageBase64,
          temperature: this.temperature,
          maxTokens: this.maximumTokens
        });
        communicator.sendLog(`The generated caption took ${result.durationInMilliseconds} ms and returned the response '${result.content}'`, "debug");
        generatedFeatures.push({ name: result.model, value: result.content });
      }
      else
      {
        communicator.sendLog(`Skipping caption generation: model '${model}' is not available on the llama.cpp server`, "warn");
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
      })
    });
  }

  private async downloadImageAsBase64Jpeg(imageId: string): Promise<string>
  {
    const edge = 1_024;
    const blob: Blob = await this.getImageApi().imageDownload({
      id: imageId,
      format: ImageFormat.Jpeg,
      width: edge,
      height: edge,
      resizeRender: ImageResizeRender.Outbox,
      stripMetadata: true
    });
    const buffer = Buffer.from(await blob.arrayBuffer());
    return buffer.toString("base64");
  }

  private async verifyLlamaServer(communicator: Communicator, isStartup: boolean): Promise<boolean>
  {
    if (this.llamaClient === undefined)
    {
      return false;
    }

    if (isStartup === true)
    {
      communicator.sendLog(`Verifying llama.cpp server connectivity at '${this.llamaClient.baseUrl}'…`, "debug");
    }

    const health = await this.llamaClient.checkHealth();
    if (health.isReady === true)
    {
      communicator.sendLog("llama.cpp server is ready", "debug");
      return true;
    }

    if (health.isReachable === true && health.isReady === false)
    {
      communicator.sendLog("llama.cpp server is currently loading model weights into memory", "warn");
      return false;
    }

    communicator.sendLog(`Cannot connect to llama.cpp server at '${this.llamaClient.baseUrl}'${health.details !== undefined ? `. Reason: ${health.details}.` : ""}`, "warn");
    return false;
  }

}

new LlamaCppExtension().run().catch(error =>
{
  console.error(error);
  throw error;
});
