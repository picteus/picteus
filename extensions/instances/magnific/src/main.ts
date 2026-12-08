import path from "node:path";
import fs from "node:fs";

import AdmZip from "adm-zip";

import {
  type ApplicationMetadata,
  type CommandParameters,
  Communicator,
  GenerationRecipe,
  Helper,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  type InstructionsPrompt,
  IntentDialogType,
  IntentToastType,
  PicteusExtension,
  PromptKind,
  Repository,
  SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import {
  Configuration,
  GetStyleTransferTaskStatus200Response,
  ImageExpandApi,
  ImageUpscalerApi,
  ImageUpscaleRequestContentEngineEnum,
  ImageUpscaleRequestContentOptimizedForEnum,
  ImageUpscaleRequestContentScaleFactorEnum
} from "./generated";

import { computeMagnificRecipeUi } from "./instructions";


interface MagnificGenerationParameters
{
  model: string;
  prompt?: string;
}

interface MagnificApiInvoker
{

  computeGenerationParameters(parameters: Record<string, any>): MagnificGenerationParameters;

  post(generationParameters: MagnificGenerationParameters, buffer: Buffer): Promise<GetStyleTransferTaskStatus200Response>;

  idGet(taskId: string): Promise<GetStyleTransferTaskStatus200Response>;

}

class UpscaleInvoker implements MagnificApiInvoker
{

  private readonly api: ImageUpscalerApi;

  constructor(magnificApiKey: string)
  {
    this.api = new ImageUpscalerApi(new Configuration({ apiKey: magnificApiKey }));
  }

  computeGenerationParameters(parameters: Record<string, any>): MagnificGenerationParameters
  {
    const engine: ImageUpscaleRequestContentEngineEnum = parameters["engine"];
    const scaleFactor: ImageUpscaleRequestContentScaleFactorEnum = parameters["scaleFactor"];
    const optimizedFor: ImageUpscaleRequestContentOptimizedForEnum = parameters["optimizedFor"];
    const creativity: number = parameters["creativity"];
    const hdr: number = parameters["hdr"];
    const resemblance: number = parameters["resemblance"];
    const fractality: number = parameters["fractality"];
    const prompt: string | undefined = parameters["prompt"] === "" ? undefined : parameters["prompt"];

    interface UpscaleGenerationParameters
      extends MagnificGenerationParameters
    {
      engine?: ImageUpscaleRequestContentEngineEnum;
      scaleFactor?: ImageUpscaleRequestContentScaleFactorEnum;
      optimizedFor?: ImageUpscaleRequestContentOptimizedForEnum;
      creativity?: number;
      hdr?: number;
      resemblance?: number;
      fractality?: number;
    }

    return {
      prompt,
      model: `magnifik/${engine}`,
      engine,
      scaleFactor,
      optimizedFor,
      creativity,
      hdr,
      resemblance,
      fractality
    } as UpscaleGenerationParameters;
  }

  async post(generationParameters: MagnificGenerationParameters, buffer: Buffer): Promise<GetStyleTransferTaskStatus200Response>
  {
    return await this.api.v1AiImageUpscalerPost({
      imageUpscaleRequestContent: {
        image: buffer.toString("base64"), ...generationParameters
      }
    });
  }

  async idGet(taskId: string): Promise<GetStyleTransferTaskStatus200Response>
  {
    return await this.api.v1AiImageUpscalerTaskIdGet({ taskId });
  }

}

class ExpandInvoker implements MagnificApiInvoker
{

  private readonly api: ImageExpandApi;

  constructor(apiKey: string)
  {
    this.api = new ImageExpandApi(new Configuration({ apiKey }));
  }

  computeGenerationParameters(parameters: Record<string, any>): MagnificGenerationParameters
  {
    const left: number = parameters["left"];
    const right: number = parameters["right"];
    const top: number = parameters["top"];
    const bottom: number = parameters["bottom"];
    const prompt: string | undefined = parameters["prompt"] === "" ? undefined : parameters["prompt"];

    interface ExpandGenerationParameters
      extends MagnificGenerationParameters
    {
      left: number;
      right: number;
      top: number;
      bottom: number;
    }

    return {
      prompt,
      model: `black-forest-labs/fluxpro`,
      left,
      right,
      top,
      bottom
    } as ExpandGenerationParameters;
  }

  async post(generationParameters: MagnificGenerationParameters, buffer: Buffer): Promise<GetStyleTransferTaskStatus200Response>
  {
    return await this.api.v1AiImageExpandFluxProPost({
      imageExpandRequest: {
        image: buffer.toString("base64"), ...generationParameters
      }
    });
  }

  async idGet(taskId: string): Promise<GetStyleTransferTaskStatus200Response>
  {
    return await this.api.v1AiImageExpandFluxProTaskIdGet({ taskId });
  }

}

class MagnificExtension extends PicteusExtension
{

  private magnificApiKey ?: string;

  private repository?: Repository;

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    this.magnificApiKey = value["apiKey"];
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
  }

  protected async onImageCreated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTagsAndFeatures(imageId);
  }

  protected async onImageUpdated(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTagsAndFeatures(imageId);
  }

  protected async onComputeImageTags(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeTags(imageId, await this.extractApplicationMetadataRecipe(imageId));
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeFeatures(imageId, await this.extractApplicationMetadataRecipe(imageId));
  }

  protected async onImagesCommand(communicator: Communicator, commandId: string, imageIds: string[], parameters: CommandParameters): Promise<void>
  {
    if (commandId === "magnifyImage")
    {
      await this.processImages(communicator, parameters, imageIds, new UpscaleInvoker(this.magnificApiKey));
    }
    else if (commandId === "expandImage")
    {
      await this.processImages(communicator, parameters, imageIds, new ExpandInvoker(this.magnificApiKey));
    }
  }

  private async computeTagsAndFeatures(imageId: string): Promise<void>
  {
    const recipe: GenerationRecipe = await this.extractApplicationMetadataRecipe(imageId);
    await this.computeTags(imageId, recipe);
    await this.computeFeatures(imageId, recipe);
  }

  private async computeTags(imageId: string, recipe: GenerationRecipe | undefined): Promise<void>
  {
    if (recipe === undefined)
    {
      return;
    }
    await this.getImageApi().imageSetTags({
      id: imageId,
      extensionId: this.extensionId,
      requestBody: recipe.prompt.kind !== PromptKind.Instructions ? [] : [ this.extensionId ]
    });
  }

  private async computeFeatures(imageId: string, recipe: GenerationRecipe | undefined): Promise<void>
  {
    if (recipe === undefined)
    {
      return;
    }
    if (recipe.prompt.kind !== PromptKind.Instructions)
    {
      return;
    }
    const prompt: InstructionsPrompt = recipe.prompt as InstructionsPrompt;
    const instructions: Record<string, unknown> = prompt.value;
    const recipeUi = computeMagnificRecipeUi(instructions);
    await this.getImageApi().imageEnsureFeatures({
      id: imageId,
      extensionId: this.extensionId,
      imageFeature: [
        {
          type: ImageFeatureType.Recipe,
          format: ImageFeatureFormat.Ui,
          value: recipeUi.toString()
        }
      ]
    });
  }

  private async extractApplicationMetadataRecipe(imageId: string): Promise<GenerationRecipe | undefined>
  {
    const applicationMetadata = await this.getImageApi().imageGetApplicationMetadata({ id: imageId });
    const magnificApplicationMetadataItem = applicationMetadata.items.find(item => item.extensionId === this.extensionId);
    if (magnificApplicationMetadataItem === undefined)
    {
      return undefined;
    }
    return magnificApplicationMetadataItem.value as GenerationRecipe;
  }

  private async processImages(communicator: Communicator, parameters: Record<string, any>, imageIds: string[], invoker: MagnificApiInvoker): Promise<void>
  {
    if ((await this.checkMagnificApiKey(communicator)) === false)
    {
      return communicator.launchIntent({
        toast: {
          type: IntentToastType.Cancel,
          subtitle: "The Magnific API key is not defined"
        }
      });
    }
    const processImageUrls = async (imageId: string, taskId: string, generationParameters: MagnificGenerationParameters, urls: string[] | null): Promise<void> =>
    {
      if (urls === null)
      {
        // The processing generated an error
        await communicator.launchIntent<boolean>({
          dialog:
            {
              type: IntentDialogType.Error,
              title: "Generation error",
              description: "The image generation failed for an unknown error",
              details: "If this extension is not buggy, the issue comes the Magnific API server.",
              buttons: { yes: "OK" }
            }
        });
      }
      else
      {
        const downloadImage = async (url: string): Promise<Blob> =>
        {
          // We fetch the generated image
          const response = await fetch(url);
          const arrayBuffer = await response.arrayBuffer();
          return new Blob([ arrayBuffer ], {});
        };
        const handleImageUrl = async (index: number | undefined, url: string): Promise<void> =>
        {
          const blob = await downloadImage(url);
          const recipe: GenerationRecipe =
            {
              schemaVersion: Helper.GENERATION_RECIPE_SCHEMA_VERSION,
              modelTags: [ generationParameters.model ],
              software: "picteus",
              inputAssets: [ imageId ],
              url,
              prompt:
                {
                  kind: PromptKind.Instructions,
                  value: generationParameters
                }

            };
          const applicationMetadata: ApplicationMetadata =
            {
              items: [
                {
                  extensionId: this.extensionId,
                  value: recipe
                }
              ]
            };
          const image = await this.getRepositoryApi().repositoryStoreImage({
            id: this.repository!.id,
            nameWithoutExtension: `${taskId}${index === undefined ? "" : `-${index}`}`,
            parentId: imageId,
            applicationMetadata: JSON.stringify(applicationMetadata),
            sourceUrl: url,
            body: blob
          });
          await this.getImageApi().imageSetTags({
            id: image.id,
            extensionId: this.extensionId,
            requestBody: [ this.extensionId ]
          });
          const imageFeature: Array<ImageFeature> =
            [
              {
                type: ImageFeatureType.Recipe,
                format: ImageFeatureFormat.Json,
                value: JSON.stringify(recipe)
              }
            ];
          if (generationParameters.prompt !== undefined && generationParameters.prompt.length > 0)
          {
            imageFeature.push(
              {
                type: ImageFeatureType.Description,
                format: ImageFeatureFormat.String,
                name: "prompt",
                value: generationParameters.prompt
              }
            );
          }
          await this.getImageApi().imageSetFeatures({
            id: image.id,
            extensionId: this.extensionId,
            imageFeature
          });
        };

        for (let index = 0; index < urls.length; index++)
        {
          const url = urls[index];
          this.logger.info(`Handling the generated image with URL '${url}'`);
          await handleImageUrl(urls.length === 1 ? undefined : index, url);
        }
      }
    };
    for (const imageId of imageIds)
    {
      // We retrieve the original image
      const blob = await this.getImageApi().imageDownload({ id: imageId, stripMetadata: true });
      const buffer = Buffer.from(await blob.arrayBuffer());
      const generationParameters: MagnificGenerationParameters = invoker.computeGenerationParameters(parameters);
      const extractGeneratedUrls = (response: GetStyleTransferTaskStatus200Response): string[] | null | undefined =>
      {
        const status = response.data.status;
        if (status !== "COMPLETED" && status !== "FAILED")
        {
          return undefined;
        }
        else
        {
          return status === "FAILED" ? null : response.data.generated;
        }
      };

      communicator.sendLog(`Running a processing via Magnific on the image with id '${imageId}'`, "info");
      const postResponse: GetStyleTransferTaskStatus200Response = await invoker.post(generationParameters, buffer);
      let urls = extractGeneratedUrls(postResponse);
      const taskId = postResponse.data.taskId;
      while (urls === undefined)
      {
        await new Promise<void>(resolve =>
        {
          setTimeout(resolve, 1_000);
        });
        communicator.sendLog(`Checking for the Magnific processing with id '${taskId}'`, "debug");
        const idGetResponse: GetStyleTransferTaskStatus200Response = await invoker.idGet(taskId);
        urls = extractGeneratedUrls(idGetResponse);
      }
      await processImageUrls(imageId, taskId, generationParameters, urls);
    }
  }

  private async checkMagnificApiKey(_communicator: Communicator): Promise<boolean>
  {
    return this.magnificApiKey !== undefined;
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
            chromeExtensionName: "Picteus Magnific",
            body: blob
          }
        );
        break;
      }
    }
  }

  private async ensureRepository(communicator: Communicator): Promise<void>
  {
    const name = PicteusExtension.getManifest().name;
    this.repository = await this.getRepositoryApi().repositoryEnsure({
      extensionId: this.extensionId,
      name,
      comment: `The ${name} repository`
    });
    communicator.sendLog(`The repository '${name}' is available`, "info");
  }

}

new MagnificExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
