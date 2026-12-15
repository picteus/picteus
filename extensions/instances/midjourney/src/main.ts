import path from "node:path";
import fs from "node:fs";
import AdmZip from "adm-zip";

import {
  Communicator,
  type GenerationRecipe,
  Helper,
  type ImageMetadata,
  PicteusExtension,
  PromptKind,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";
import { MidjourneyInstructions } from "./instructions";


class MidjourneyExtension extends PicteusExtension
{

  protected async onSetup(communicator: Communicator, _value: SettingsValue, reason: SetupReason): Promise<void>
  {
    if (reason === SetupReason.Start)
    {
      await this.getApiHelper().repositories.ensureExtensionRepository();
      try
      {
        await this.installChromeExtension();
      }
      catch (error)
      {
        communicator.sendLog(`Could not install the Chrome extension. Reason: '${error.message}'`, "error");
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
    await this.computeTags(imageId, await this.getApiHelper().images.getMetadata(imageId));
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeFeatures(imageId, await this.getApiHelper().images.getMetadata(imageId));
  }

  protected async computeTagsAndFeatures(imageId: string): Promise<void>
  {
    const metadata = await this.getApiHelper().images.getMetadata(imageId);
    await this.computeTags(imageId, metadata);
    await this.computeFeatures(imageId, metadata);
  }

  private async computeTags(imageId: string, metadata: ImageMetadata): Promise<void>
  {
    const instructions: MidjourneyInstructions | undefined = this.computeInstructions(metadata);
    if (instructions !== undefined)
    {
      await this.getApiHelper().images.setSelfTag(imageId, true);
    }
  }

  private async computeFeatures(imageId: string, metadata: ImageMetadata): Promise<void>
  {
    const instructions: MidjourneyInstructions | undefined = this.computeInstructions(metadata);
    if (instructions !== undefined)
    {
      const recipe: GenerationRecipe =
        {
          schemaVersion: Helper.GENERATION_RECIPE_SCHEMA_VERSION,
          id: instructions.guid,
          url: instructions.url,
          modelTags: instructions.modelVersion === undefined ? [] : [ `midjourney/${instructions.modelVersion}` ],
          software: "midjourney",
          author: instructions.author,
          inceptionDate: instructions.creationDate,
          aspectRatio: instructions.aspectRatio,
          prompt: { kind: PromptKind.Instructions, value: instructions }
        };
      await this.getApiHelper().images.ensureRecipe(imageId, recipe, { uiContainer: instructions.toUiContainer() });
    }
  }

  private computeInstructions(metadata: ImageMetadata): MidjourneyInstructions | undefined
  {
    if (metadata.all !== undefined)
    {
      return MidjourneyInstructions.parseMetadata(JSON.parse(metadata.all));
    }
    return undefined;
  }

  private async installChromeExtension()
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
          manifest["action"]["default_title"] = JSON.stringify({
            webServicesBaseUrl: this.webServicesBaseUrl,
            apiKey: this.apiKey
          });
          newZip.addFile(entryName.substring(entryPrefix.length), Buffer.from(JSON.stringify(manifest)));
        }

        const buffer: Buffer = await newZip.toBufferPromise();
        const blob = new Blob([ Buffer.from(buffer) ]);
        await this.getExtensionApi().extensionInstallChromeExtension({
          id: this.extensionId,
          chromeExtensionName: "Picteus Midjourney",
          body: blob
        });
        break;
      }
    }
  }

}

new MidjourneyExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
