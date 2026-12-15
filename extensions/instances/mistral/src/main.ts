import {
  AiModelModality,
  type CaptionFeatureInput,
  Communicator,
  type ComputeImageCaption,
  type ComputeImageEligibleTags,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  ExtensionDiagnosticKey,
  ImageFormat,
  type Information,
  PicteusExtension,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import { MistralClient, MistralError } from "./mistralClient.js";


class MistralExtension extends PicteusExtension
{

  private mistralApiKey?: string;

  private maximumTokens?: number;

  private mistralClient?: MistralClient;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousApiKey: string | undefined = this.mistralApiKey;
    this.mistralApiKey = value["apiKey"];
    this.maximumTokens = value["maximumTokens"];
    this.mistralClient = this.mistralApiKey === undefined ? undefined : new MistralClient(this.mistralApiKey);
    await this.onAssess(communicator, value);

    if (reason === SetupReason.Settings && this.mistralApiKey !== previousApiKey)
    {
      if (this.mistralClient !== undefined)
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
    const client: MistralClient | undefined = this.mistralClient;
    if (client === undefined)
    {
      return;
    }

    await this.getApiHelper().extension.declareAiModels(
      async () =>
      {
        const modelDetails = await client.getAvailableModelDetails();
        return modelDetails.map((detail) =>
          ({
            technicalId: detail.id,
            name: detail.name,
            comment: detail.comment,
            modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
          }));
      },
      {
        classifyConcern: (error: unknown) =>
          error instanceof MistralError && error.isApiKeyInvalid === true
            ? DiagnosticConcern.Authentication
            : DiagnosticConcern.Connectivity,
        formatErrorExplanation: (error: unknown) =>
          `Failed to retrieve available models from the Mistral API. Reason: ${error instanceof Error ? error.message : String(error)}`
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
      missingSettings.push("Mistral API key");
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
          title: "Mistral extension is not configured",
          explanation: `The following required setting(s) are missing: ${missingSettings.join(", ")}.`,
          action: "Configure the extension settings."
        };
      diagnostics.push(missingConfigurationDiagnostic);
    }

    let information: Information | undefined = undefined;
    const mistralClient: MistralClient | undefined = this.mistralClient ?? (apiKey !== undefined ? new MistralClient(apiKey) : undefined);
    if (mistralClient !== undefined)
    {
      const health = await mistralClient.checkHealth();

      if (health.isReady === true)
      {
        information = { content: "Connected to the **Mistral** API." };
      }
      else if (health.isApiKeyInvalid === true)
      {
        const authenticationDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Authentication,
            title: "Mistral API key is invalid",
            explanation: health.details !== undefined && health.details.length > 0 ? `The configured Mistral API key was rejected by the Mistral API. Reason: ${health.details}` : "The configured Mistral API key was rejected by the Mistral API.",
            action: "Verify the Mistral API key in the extension settings."
          };
        diagnostics.push(authenticationDiagnostic);
      }
      else
      {
        const unreachableDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "Mistral API is unreachable",
            explanation: health.details !== undefined && health.details.length > 0 ? `Cannot connect to the Mistral API. Reason: ${health.details}` : "Cannot connect to the Mistral API.",
            action: "Check your internet connection and try running the assessment again."
          };
        diagnostics.push(unreachableDiagnostic);
      }
    }

    await this.getApiHelper().extension.setReport(diagnostics, information);
  }

  protected async onComputeImageEligibleTags(communicator: Communicator, imageId: string, eligibleTags: ComputeImageEligibleTags[]): Promise<void>
  {
    if (this.mistralClient === undefined)
    {
      return;
    }

    const { base64: imageBase64 } = await this.getApiHelper().images.downloadBase64(
      imageId,
      { format: ImageFormat.Jpeg, edge: 1_024 }
    );
    const collectedTags: string[] = [];
    let hasComputedSuccessfully: boolean = false;

    for (const eligibleTag of eligibleTags)
    {
      const model: string = eligibleTag.aiModel.technicalId;
      communicator.sendLog(`Evaluating image against ${eligibleTag.tags.length} candidate tag(s) using model '${model}'…`, "info");

      try
      {
        const result = await this.mistralClient.extractTags(
          {
            model: model,
            imageBase64: imageBase64,
            tags: eligibleTag.tags,
            promptTemplate: eligibleTag.question,
            maxTokens: this.maximumTokens
          }
        );
        hasComputedSuccessfully = true;
        communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. Selected ${result.tags.length} tag(s): [${result.tags.join(", ")}]`, "info");
        collectedTags.push(...result.tags);
      }
      catch (error: unknown)
      {
        const errorMessage: string = error instanceof Error ? error.message : String(error);
        communicator.sendLog(`Failed to compute tags for image '${imageId}' with model '${model}'. Reason: ${errorMessage}`, "error");
      }
    }

    if (hasComputedSuccessfully === true)
    {
      await this.getApiHelper().images.setTags(imageId, collectedTags);
    }
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if (this.mistralClient === undefined)
    {
      return;
    }

    const { base64: imageBase64 } = await this.getApiHelper().images.downloadBase64(
      imageId,
      { format: ImageFormat.Jpeg, edge: 1_024 }
    );
    const generatedCaptions: CaptionFeatureInput[] = [];

    for (const caption of captions)
    {
      const model: string = caption.aiModel.technicalId;
      const question: string = caption.question;
      communicator.sendLog(`Generating caption for image '${imageId}' using model '${model}'…`, "info");

      try
      {
        const result = await this.mistralClient.generateChatCompletion(
          {
            model: model,
            prompt: question,
            imageBase64: imageBase64,
            maxTokens: this.maximumTokens
          }
        );

        communicator.sendLog(`The generated caption took ${result.durationInMilliseconds} ms and returned the response '${result.content}'`, "debug");

        if (result.content.length > 0)
        {
          generatedCaptions.push(
            {
              modelTechnicalId: model,
              value: result.content
            }
          );
        }
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Failed to compute caption for the image with model '${model}'. Reason: ${error instanceof Error ? error.message : String(error)}`, "error");
      }
    }

    await this.getApiHelper().images.setCaptions(imageId, generatedCaptions);
  }

}

new MistralExtension().run().catch(
  (error: unknown) =>
  {
    console.error(error);
    throw error;
  }
);
