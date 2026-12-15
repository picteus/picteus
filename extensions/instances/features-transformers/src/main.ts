import * as path from "path";
import * as fs from "fs";
import { Log } from "ts-tiny-log";
import { LogLevel } from "ts-tiny-log/levels";

import {
  AiModelModality,
  Communicator,
  type ComputeImageCaption,
  ImageFormat,
  PicteusExtension,
  type SettingsValue
} from "@picteus/extension-sdk";

import { Classifiers } from "./classifiers";


class FeaturesTransformersExtension extends PicteusExtension
{

  private static readonly modelTechnicalId = "vit-gpt2-image-captioning";

  private readonly classifiers: Classifiers = new Classifiers(new Log({
    level: LogLevel.debug,
    shouldWriteTimestamp: true
  }), path.join(PicteusExtension.getCacheDirectoryPath()));

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    await this.getApiHelper().extension.setAiModels([
      {
        technicalId: FeaturesTransformersExtension.modelTechnicalId,
        name: "ViT-GPT2",
        comment: "Image captioning via ViT-GPT2 transformer model",
        modalities: [ AiModelModality.ImageCaptions ]
      }
    ]);
  }

  protected async onComputeImageCaptions(communicator: Communicator, imageId: string, _captions: ComputeImageCaption[]): Promise<void>
  {
    await this.computeFeatures(communicator, imageId);
  }

  private async computeFeatures(communicator: Communicator, imageId: string): Promise<void>
  {
    const filePath = await this.getImageBuffer(communicator, imageId);
    try
    {
      const caption = await this.computeCaption(communicator, filePath);
      await this.getApiHelper().images.setCaptions(imageId, [
        {
          modelTechnicalId: FeaturesTransformersExtension.modelTechnicalId,
          value: caption
        }
      ]);
    }
    finally
    {
      fs.rmSync(filePath);
    }
  }

  async getImageBuffer(communicator: Communicator, imageId: string): Promise<string>
  {
    communicator.sendLog(`Downloading the bitmap for the image`, "info");
    const imageBytes: Uint8Array = await this.getApiHelper().images.downloadBytes(imageId, {
      format: ImageFormat.Png,
      edge: 1_024
    });
    const buffer = Buffer.from(imageBytes);
    const filePath = path.join(".", `${imageId}.png`);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  private async computeCaption(communicator: Communicator, filePath: string): Promise<string>
  {
    communicator.sendLog(`Computing the caption for the image`, "info");
    const caption = await this.classifiers.computeCaption(filePath);
    communicator.sendLog(`The image caption is '${caption}'`, "debug");
    return caption;
  }

}

new FeaturesTransformersExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
