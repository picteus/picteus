import {
  AiModelModality,
  color,
  CommandParameters,
  Communicator,
  type ComputeImageEmbedding,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  PicteusExtension,
  type SettingsValue,
  SetupReason,
  Shape,
  Size,
  UiContainer
} from "@picteus/extension-sdk";

import { type ColorLibrary, createColorExtractor, RGBColor, rgbToHex } from "./ColorExtractor";
import { generateColorEmbedding } from "./EmbeddingGenerator";


const DOMINANT_COLOR_FEATURE_NAME_PREFIX = "dominant-colors";


class ColorEmbeddingsExtension extends PicteusExtension
{

  private static readonly colorTechnicalId = "color";

  private colorLibrary: ColorLibrary;

  private colorCount: number;

  protected async onSetup(_communicator: Communicator, value: SettingsValue, _reason: SetupReason): Promise<void>
  {
    this.colorLibrary = value["colorLibrary"] as ColorLibrary ?? "color-thief";
    this.colorCount = value["colorCount"] ?? 8;
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    await this.getApiHelper().extension.setAiModels([
      {
        technicalId: ColorEmbeddingsExtension.colorTechnicalId,
        name: "Color",
        comment: "Color embedding based on dominant RGB palette",
        modalities: [ AiModelModality.ImageEmbeddings ]
      }
    ]);
  }

  protected async onImageCreated(communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeAndStoreFeatures(communicator, imageId);
  }

  protected async onImageUpdated(communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeAndStoreFeatures(communicator, imageId);
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.storeFeatures(imageId, await this.extractColors(imageId));
  }

  protected async onComputeImageEmbeddings(_communicator: Communicator, imageId: string, embeddings: ComputeImageEmbedding[]): Promise<void>
  {
    if (embeddings.some((embedding) => embedding.aiModel.technicalId === ColorEmbeddingsExtension.colorTechnicalId))
    {
      await this.storeEmbeddings(imageId, await this.extractColors(imageId));
    }
  }

  protected async onImagesCommand(communicator: Communicator, commandId: string, imageIds: string[], _parameters: CommandParameters): Promise<void>
  {
  }

  private async computeAndStoreFeatures(communicator: Communicator, imageId: string): Promise<void>
  {
    const colors = await this.extractColors(imageId);
    await this.storeFeatures(imageId, colors);
    communicator.sendLog(`Computed the color embedding and dominant color features for the image`, "info");
  }

  private async storeEmbeddings(imageId: string, colors: RGBColor[]): Promise<void>
  {
    const embeddingValues = generateColorEmbedding(colors, this.colorCount);
    await this.getApiHelper().images.ensureEmbeddings(imageId, [
      { id: ColorEmbeddingsExtension.colorTechnicalId, values: embeddingValues }
    ]);
  }

  private async storeFeatures(imageId: string, colors: RGBColor[]): Promise<void>
  {
    const dominantColorFeatures: ImageFeature[] = colors.slice(0, this.colorCount).map((color, index) =>
      ({
        type: ImageFeatureType.Physics,
        format: ImageFeatureFormat.String,
        name: `${DOMINANT_COLOR_FEATURE_NAME_PREFIX}-${index + 1}`,
        value: rgbToHex(color)
      }));

    const uiFeature: ImageFeature =
      {
        type: ImageFeatureType.Physics,
        format: ImageFeatureFormat.Ui,
        name: DOMINANT_COLOR_FEATURE_NAME_PREFIX,
        value: this.computeFeatureUiContainer(colors).toString()
      };

    await this.getApiHelper().images.setFeatures(imageId, [ ...dominantColorFeatures, uiFeature ]);
  }

  private async extractColors(imageId: string): Promise<RGBColor[]>
  {
    const imageBytes = await this.getApiHelper().images.downloadBytes(imageId, {
      format: ImageFormat.Png,
      edge: 512
    });
    const imageBuffer = Buffer.from(imageBytes);
    return await createColorExtractor(this.colorLibrary).extractColors(imageBuffer, this.colorCount);
  }

  private computeFeatureUiContainer(colors: RGBColor[]): UiContainer
  {
    const hexColors = colors.slice(0, this.colorCount).map((colorItem) => rgbToHex(colorItem));
    return UiContainer.builder().addFlowing(hexColors.map((hexColor) => color(hexColor, {
      shape: Shape.square,
      size: Size.large,
      modifiers: { copyable: true }
    }))).build();
  }

}

new ColorEmbeddingsExtension().run().catch(console.error);
