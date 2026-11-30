import * as fs from "node:fs";
import * as path from "node:path";

import AdmZip from "adm-zip";

import {
  type AiModel,
  AiModelModality,
  type ApplicationMetadata,
  type CommandParameters,
  Communicator,
  type ComputeImageCaption,
  type ComputeImageEligibleTags,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  type GenerationRecipe,
  GenerationRecipeFromJSON,
  Helper,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  ImageResizeRender,
  type Information,
  IntentToastType,
  PicteusExtension,
  PromptKind,
  type Repository,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import { GeminiClient, GeminiError, type GenerateImageResult, type ReferenceImage } from "./geminiClient.js";


class GeminiExtension extends PicteusExtension
{

  private geminiApiKey?: string;

  private maximumTokens?: number;

  private geminiClient?: GeminiClient;

  private repository?: Repository;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    const previousApiKey: string | undefined = this.geminiApiKey;
    this.geminiApiKey = value["apiKey"];
    this.maximumTokens = value["maximumTokens"];
    this.geminiClient = this.geminiApiKey === undefined ? undefined : new GeminiClient(this.geminiApiKey);

    await this.onAssess(communicator, value);

    if (reason === SetupReason.Start)
    {
      await this.ensureRepository(communicator);
      try
      {
        await this.installChromeExtension();
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Could not install the Chrome extension. Reason: '${error instanceof Error ? error.message : String(error)}'`, "error");
      }
    }

    if (reason === SetupReason.Settings && this.geminiApiKey !== previousApiKey)
    {
      if (this.geminiClient !== undefined)
      {
        await this.onDeclareAiModels(communicator, value);
      }
      else
      {
        await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId, key: "aiModels" });
      }
    }
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    if (this.geminiClient === undefined)
    {
      return;
    }

    try
    {
      const modelDetails = await this.geminiClient.getAvailableModelDetails();
      const retrievedModels: AiModel[] = modelDetails.map((detail) =>
        {
          return {
            technicalId: detail.id,
            name: detail.name,
            comment: detail.comment,
            modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags ]
          };
        }
      );
      await this.getExtensionApi().extensionSetAiModels(
        {
          id: this.extensionId,
          aiModel: retrievedModels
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
            concern: error instanceof GeminiError && error.isApiKeyInvalid === true ? DiagnosticConcern.Authentication : DiagnosticConcern.Connectivity,
            title: "AI models declaration failure",
            explanation: `Failed to retrieve available models from the Gemini API. Reason: ${error instanceof Error ? error.message : String(error)}`
          }
        ]
      });
    }
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const apiKey: string | undefined = value["apiKey"];
    const maximumTokens: number | undefined = value["maximumTokens"];

    const missingSettings: string[] = [];
    if (apiKey === undefined)
    {
      missingSettings.push("Google Gemini API key");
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
          title: "Google Gemini extension is not configured",
          explanation: `The following required setting(s) are missing: ${missingSettings.join(", ")}.`,
          action: "Configure the extension settings."
        };
      diagnostics.push(missingConfigurationDiagnostic);
    }

    let information: Information | undefined = undefined;
    const geminiClient: GeminiClient | undefined = this.geminiClient ?? (apiKey !== undefined ? new GeminiClient(apiKey) : undefined);
    if (geminiClient !== undefined)
    {
      const health = await geminiClient.checkHealth();

      if (health.isReady === true)
      {
        if (this.geminiClient === undefined && apiKey === this.geminiApiKey)
        {
          this.geminiClient = geminiClient;
        }
        information = { content: "Connected to the **Google Gemini** API." };
      }
      else if (health.isApiKeyInvalid === true)
      {
        const authenticationDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Authentication,
            title: "Google Gemini API key is invalid",
            explanation: health.details !== undefined && health.details.length > 0 ? `The configured Google Gemini API key was rejected by the Gemini API. Reason: ${health.details}` : "The configured Google Gemini API key was rejected by the Gemini API.",
            action: "Verify the Google Gemini API key in the extension settings."
          };
        diagnostics.push(authenticationDiagnostic);
      }
      else
      {
        const unreachableDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "Google Gemini API is unreachable",
            explanation: health.details !== undefined && health.details.length > 0 ? `Cannot connect to the Google Gemini API. Reason: ${health.details}` : "Cannot connect to the Google Gemini API.",
            action: "Check your internet connection and try running the assessment again."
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
    if (this.geminiClient === undefined)
    {
      communicator.sendLog("Gemini API key is not configured: skipping eligible tags computation", "warn");
      return;
    }

    const imageBase64: string = await this.downloadImageAsBase64Jpeg(imageId);
    const collectedTags: string[] = [];
    let hasComputedSuccessfully: boolean = false;

    for (const eligibleTag of eligibleTags)
    {
      const model: string = eligibleTag.aiModel.technicalId;
      communicator.sendLog(`Evaluating image against ${eligibleTag.tags.length} candidate tag(s) using model '${model}'…`, "info");

      try
      {
        const result = await this.geminiClient.extractTags(
          {
            model: model,
            imageBase64: imageBase64,
            tags: eligibleTag.tags,
            promptTemplate: eligibleTag.question,
            maxTokens: this.maximumTokens
          }
        );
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
      catch (error: unknown)
      {
        communicator.sendLog(`Failed to compute tags for the image with model '${model}'. Reason: ${error instanceof Error ? error.message : String(error)}`, "error");
      }
    }

    if (hasComputedSuccessfully === true)
    {
      const uniqueTags: string[] = Array.from(new Set(collectedTags));
      await this.getImageApi().imageSetTags(
        {
          id: imageId,
          extensionId: this.extensionId,
          requestBody: uniqueTags
        }
      );
      communicator.sendLog(`Updated tags for image '${imageId}'`, "info");
    }
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, captions: ComputeImageCaption[]): Promise<void>
  {
    if (this.geminiClient === undefined)
    {
      communicator.sendLog("Gemini API key is not configured: skipping image captions computation", "warn");
      return;
    }

    const imageBase64: string = await this.downloadImageAsBase64Jpeg(imageId);
    const generatedFeatures: Array<{ name: string; value: string }> = [];

    for (const caption of captions)
    {
      const model: string = caption.aiModel.technicalId;
      const question: string = caption.question;
      communicator.sendLog(`Generating caption for image '${imageId}' using model '${model}'…`, "info");

      try
      {
        const result = await this.geminiClient.generateChatCompletion(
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
          generatedFeatures.push(
            {
              name: model,
              value: result.content
            }
          );
        }
      }
      catch (error: unknown)
      {
        if (error instanceof GeminiError && error.isApiKeyInvalid === true)
        {
          this.geminiClient = undefined;
        }
        communicator.sendLog(`Failed to compute caption for the image with model '${model}'. Reason: ${error instanceof Error ? error.message : String(error)}`, "error");
      }
    }

    if (generatedFeatures.length > 0)
    {
      await this.getImageApi().imageEnsureFeatures(
        {
          id: imageId,
          extensionId: this.extensionId,
          imageFeature: generatedFeatures.map(
            (feature) =>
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
      communicator.sendLog(`Updated ${generatedFeatures.length} caption feature(s) for image '${imageId}'`, "info");
    }
  }

  protected async onImagesCommand(communicator: Communicator, commandId: string, imageIds: string[], parameters: CommandParameters): Promise<void>
  {
    if (commandId === "modify")
    {
      await this.generateImage(communicator, parameters, imageIds);
    }
    else if (commandId === "reindexFromApplicationMetadata")
    {
      await this.reindexFromApplicationMetadata(communicator, imageIds);
    }
  }

  protected async onProcessCommand(communicator: Communicator, commandId: string, parameters: CommandParameters): Promise<void>
  {
    if (commandId === "generate")
    {
      await this.generateImage(communicator, parameters);
    }
  }

  private async computeTags(imageId: string): Promise<void>
  {
    const metadata = await this.getImageApi().imageGetMetadata(
      {
        id: imageId
      }
    );
    let hasMatchingSoftwareMetadata: boolean = false;
    if (metadata.all !== undefined)
    {
      const json = JSON.parse(metadata.all);
      hasMatchingSoftwareMetadata = json["Software"] === "Picasa" || json["Credit"] === "Made with Google AI";
    }
    await this.getImageApi().imageSetTags(
      {
        id: imageId,
        extensionId: this.extensionId,
        requestBody: hasMatchingSoftwareMetadata === false ? [] : [ this.extensionId ]
      }
    );
  }

  private async generateImage(communicator: Communicator, parameters: CommandParameters, imageIds?: string[]): Promise<void>
  {
    if (this.geminiClient === undefined)
    {
      return await communicator.launchIntent<void>(
        {
          toast:
            {
              type: IntentToastType.Cancel,
              subtitle: "The Gemini API key is not defined"
            }
        }
      );
    }

    const model: string = String(parameters["model"]);
    const aspectRatio: string = String(parameters["aspectRatio"]);
    const prompt: string = String(parameters["prompt"]);
    communicator.sendLog(`Asking Gemini to generate an image with prompt '${prompt}'`, "debug");

    const referenceImages: ReferenceImage[] = [];
    if (imageIds !== undefined)
    {
      for (const imageId of imageIds)
      {
        const edge = 1_024;
        const blob = await this.getImageApi().imageDownload(
          {
            id: imageId,
            format: ImageFormat.Png,
            stripMetadata: true,
            width: edge,
            height: edge
          }
        );
        const buffer = Buffer.from(await blob.arrayBuffer());
        referenceImages.push(
          {
            data: buffer.toString("base64"),
            mimeType: "image/png"
          }
        );
      }
    }

    let result: GenerateImageResult;
    try
    {
      result = await this.geminiClient.generateImage({ model, prompt, aspectRatio, referenceImages });
    }
    catch (error: unknown)
    {
      const subtitle = error instanceof Error ? error.message : String(error);
      return await communicator.launchIntent<void>(
        {
          toast:
            {
              type: IntentToastType.Error,
              subtitle: subtitle
            }
        }
      );
    }

    communicator.sendLog(`Gemini responded in ${result.durationInMilliseconds} ms with ${result.totalPartsCount} part(s)`, "debug");

    for (const generatedImage of result.images)
    {
      const buffer = Buffer.from(generatedImage.data, "base64");
      const blob = new Blob([ buffer ], {});
      const aspectRatioTokens = aspectRatio.split(":");
      const numericAspectRatio = Number.parseFloat(aspectRatioTokens[0]) / Number.parseFloat(aspectRatioTokens[1]);
      const recipe: GenerationRecipe =
        {
          schemaVersion: Helper.GENERATION_RECIPE_SCHEMA_VERSION,
          modelTags: [ `google/${model}` ],
          software: PicteusExtension.SOFTWARE,
          aspectRatio: Number.parseFloat(numericAspectRatio.toFixed(4)),
          prompt:
            {
              kind: PromptKind.Textual,
              text: prompt
            }
        };

      if (imageIds !== undefined)
      {
        recipe.inputAssets = imageIds;
      }

      const applicationMetadata: ApplicationMetadata =
        {
          items: [
            {
              extensionId: this.extensionId,
              value: recipe
            }
          ]
        };

      const image = await this.getRepositoryApi().repositoryStoreImage(
        {
          id: this.repository!.id,
          nameWithoutExtension: generatedImage.displayName,
          parentId: imageIds?.length === 1 ? imageIds[0] : undefined,
          applicationMetadata: JSON.stringify(applicationMetadata),
          body: blob
        }
      );

      await this.getImageApi().imageEnsureTags(
        {
          id: image.id,
          extensionId: this.extensionId,
          requestBody: [ this.extensionId ]
        }
      );

      await this.getImageApi().imageEnsureFeatures(
        {
          id: image.id,
          extensionId: this.extensionId,
          imageFeature: [
            {
              type: ImageFeatureType.Recipe,
              format: ImageFeatureFormat.Json,
              value: JSON.stringify(recipe)
            }
          ]
        }
      );

      await communicator.launchIntent<void>(
        {
          images:
            {
              images: [
                {
                  imageId: image.id,
                  details:
                    {
                      title: image.name,
                      description: prompt
                    }
                }
              ],
              content:
                {
                  title: "Generated Images",
                  subtitle: "1 generated image",
                  description: "This is the generated image.",
                  details: `It was generated through the \`${model}\` model with the ${aspectRatio} aspect ratio, from the following prompt:\n*${prompt.split("\n").map(line => `> ${line}`).join("\n")}`
                }
            }
        }
      );
    }
  }

  private async reindexFromApplicationMetadata(communicator: Communicator, imageIds: string[]): Promise<void>
  {
    for (const imageId of imageIds)
    {
      const imageMetadata = await this.getImageApi().imageGetMetadata({ id: imageId });
      const targetPrinterMetadataRaw = JSON.parse(imageMetadata.all)["TargetPrinter"];
      if (targetPrinterMetadataRaw !== undefined)
      {
        const targetPrinterMetadata = JSON.parse(targetPrinterMetadataRaw);
        const picteusMetadataItems = targetPrinterMetadata["picteus"];
        if (picteusMetadataItems !== undefined)
        {
          const picteusMetadata: Array<{
            extensionId: string,
            value: GenerationRecipe
          }> = picteusMetadataItems["items"];
          for (const picteusMetadatum of picteusMetadata)
          {
            if (picteusMetadatum.extensionId === this.extensionId)
            {
              const tags = await this.getImageApi().imageGetTags({ extensionId: this.extensionId, id: imageId });
              if (tags.filter(tag => tag === this.extensionId).length === 0)
              {
                const features = await this.getImageApi().imageGetFeatures({
                  extensionId: this.extensionId,
                  id: imageId
                });
                const recipe = features.find(feature => feature.type === ImageFeatureType.Recipe);
                if (recipe === undefined)
                {
                  communicator.forEntity({ type: "image", id: imageId });
                  communicator.sendLog(`Reverting the recipe`, "debug");
                  const metadataRecipe = GenerationRecipeFromJSON(picteusMetadatum.value);
                  await this.getImageApi().imageEnsureFeatures(
                    {
                      id: imageId,
                      extensionId: this.extensionId,
                      imageFeature: [
                        {
                          type: ImageFeatureType.Recipe,
                          format: ImageFeatureFormat.Json,
                          value: JSON.stringify(metadataRecipe)
                        }
                      ]
                    }
                  );
                  await this.getImageApi().imageEnsureTags(
                    {
                      id: imageId,
                      extensionId: this.extensionId,
                      requestBody: [ this.extensionId ]
                    }
                  );
                }
              }
            }
          }
        }
      }
    }
  }

  private async installChromeExtension(): Promise<void>
  {
    const distributionDirectoryPath = path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "dist");
    const fileNames = fs.readdirSync(distributionDirectoryPath);
    for (const fileName of fileNames)
    {
      if (fileName.endsWith(".zip") === true)
      {
        this.logger.debug("Repackaging the Chrome extension");
        // We need a fresh new zip to avoid issues with AdmZip when modifying entries
        const newZip: AdmZip = new AdmZip();
        {
          const zip: AdmZip = new AdmZip(fs.readFileSync(path.join(distributionDirectoryPath, fileName)));
          // We add all existing entries
          const entryPrefix = "package/";
          const entryName = `${entryPrefix}manifest.json`;
          for (const entry of zip.getEntries())
          {
            if (entry.entryName !== entryName)
            {
              newZip.addFile(entry.entryName.substring(entryPrefix.length), entry.getData(), entry.comment, entry.attr);
            }
          }
          const entry = zip.getEntry(entryName);
          const manifest = JSON.parse(entry.getData().toString("utf-8"));
          manifest["action"]["default_title"] = JSON.stringify(
            {
              webServicesBaseUrl: this.webServicesBaseUrl,
              apiKey: this.apiKey
            }
          );
          newZip.addFile(entryName.substring(entryPrefix.length), Buffer.from(JSON.stringify(manifest)));
        }

        const buffer: Buffer = await newZip.toBufferPromise();
        const blob = new Blob([ Buffer.from(buffer) ]);
        await this.getExtensionApi().extensionInstallChromeExtension(
          {
            id: this.extensionId,
            chromeExtensionName: "Picteus Gemini",
            body: blob
          }
        );
        break;
      }
    }
  }

  private async downloadImageAsBase64Jpeg(imageId: string): Promise<string>
  {
    const edge: number = 1_024;
    const blob = await this.getImageApi().imageDownload(
      {
        id: imageId,
        format: ImageFormat.Jpeg,
        width: edge,
        height: edge,
        resizeRender: ImageResizeRender.Outbox,
        stripMetadata: true
      }
    );
    const arrayBuffer: ArrayBuffer = await blob.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return buffer.toString("base64");
  }

  private async ensureRepository(communicator?: Communicator): Promise<void>
  {
    const name = PicteusExtension.getManifest().name;
    this.repository = await this.getRepositoryApi().repositoryEnsure(
      {
        extensionId: this.extensionId,
        name: name,
        comment: `The ${name} repository`
      }
    );
    communicator?.sendLog(`The repository '${name}' is available`, "info");
  }

}

new GeminiExtension().run().catch((error: unknown) =>
{
  console.error(error);
  throw error;
});
