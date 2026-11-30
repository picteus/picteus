import * as path from "node:path";
import * as fs from "node:fs";
import * as process from "node:process";

import {
  AiModelModality,
  Communicator,
  EventName,
  type EventValue,
  PicteusExtension,
  type SettingsValue,
  SetupReason,
  type Versions
} from "@picteus/internal-extension-sdk";


const blotterFilePath = path.join(process.cwd(), "blotter.json");
const blotterEvents: Record<string, any>[] = [];
const saveBlotterFile = (id: string, value?: Record<string, any>) =>
{
  const entry = { id, value };
  blotterEvents.push(entry);
  console.debug(`Saving the blotter file '${blotterFilePath}' with new entry '${JSON.stringify(entry)}'`);
  fs.writeFileSync(blotterFilePath, JSON.stringify(blotterEvents, undefined, 2));
};

class TestNodeExtension extends PicteusExtension
{

  protected async onInitialize(): Promise<boolean>
  {
    const result = await super.onInitialize();
    saveBlotterFile("onInitialize");
    return result;
  }

  protected async onUpgrade(communicator: Communicator, versions: Versions): Promise<void>
  {
    saveBlotterFile("onUpgrade", versions);
    if (process.argv.find(argument => argument === "--failOnUpgrade") !== undefined)
    {
      throw new Error("onUpgrade");
    }
  }

  protected async onSetup(communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    await super.onSetup(communicator, value, reason);
    saveBlotterFile("onSetup", { reason, value: value });
    if (reason === SetupReason.Start && process.argv.find(argument => argument === "--failOnSetupStart") !== undefined)
    {
      throw new Error("onSetupStart");
    }
    if (reason === SetupReason.Settings)
    {
      if (value["parameter"] === "failOnSetupSettings")
      {
        throw new Error("onSetupSettings");
      }
      await this.onDeclareAiModels(communicator, value);
    }
  }

  protected async onDeclareAiModels(communicator: Communicator, value: SettingsValue): Promise<void>
  {
    await super.onDeclareAiModels(communicator, value);
    saveBlotterFile("onDeclareAiModels", { value });
    if (value["parameter"] === "failOnDeclareAiModels")
    {
      throw new Error("onDeclareAiModels");
    }
    const aiModels = value["parameter"] === "emptyAiModels"
      ? []
      : [
          {
            technicalId: "model-1",
            name: `Model ${typeof value["parameter"] === "string" ? value["parameter"] : "default"}`,
            modalities: [ AiModelModality.ImageCaptions ]
          }
        ];
    await this.getExtensionApi().extensionSetAiModels({ id: this.extensionId, aiModel: aiModels });
    await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId, key: "aiModels" });
  }

  protected async onAssess(communicator: Communicator, settings: SettingsValue): Promise<void>
  {
    await super.onAssess(communicator, settings);
    saveBlotterFile("onAssess", { value: settings });
    if (settings["parameter"] === "failOnAssess")
    {
      throw new Error("onAssess");
    }
    await this.getExtensionApi().extensionSetReport({
      id: this.extensionId,
      report: {
        information: { content: "Assessed successfully" },
        diagnostics: []
      }
    });
  }

  protected async onTerminate(): Promise<void>
  {
    await super.onTerminate();
    saveBlotterFile("onTerminate");
  }

  protected async onEvent(communicator: Communicator, event: EventName, value: EventValue): Promise<any>
  {
    return await super.onEvent(communicator, event, value);
  }

}

new TestNodeExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
