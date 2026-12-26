import { Injectable } from "@nestjs/common";
import { Prisma } from ".prisma/client";

import { logger } from "../logger";
import { canonicalizeJson, deepCopy, stringify } from "../utils";
import { Json } from "../bos";
import { ExtensionSettings } from "../dtos/app.dtos";
import { ExtensionRegistry } from "./extensionRegistry";
import { EventEntity, ExtensionEventAction, NotifierService } from "./notifierService";
import { RegularDatabaseService } from "./regularDatabaseService";
import {
  addJsonSchemaAdditionalProperties,
  checkUiProperties,
  computeAjv,
  computeDefaultValueFromSchema,
  stripAndExtractParametersUiProperties,
  validateSchema
} from "./utils/ajvWrapper";
import { parametersChecker } from "./utils/parametersChecker";


export interface ExtensionSettingsVersions
{
  previous?: string;
  current: string;
  upgraded: boolean;
}

@Injectable()
export class ExtensionSettingsService
{

  private onSettingsApplied?: (id: string) => void;

  constructor(private readonly regularDatabaseService: RegularDatabaseService, private readonly extensionRegistry: ExtensionRegistry, private readonly notifierService: NotifierService)
  {
    logger.debug("Instantiating an ExtensionSettingsService");
  }

  setOnSettingsApplied(listener?: (id: string) => void): void
  {
    this.onSettingsApplied = listener;
  }

  async getPersistedSettings(id: string): Promise<Prisma.ExtensionSettingsGetPayload<true> | null>
  {
    return await this.regularDatabaseService.extensionSettings.findUnique({ where: { extensionId: id } });
  }

  async updatePersistedSettings(id: string, versions: ExtensionSettingsVersions): Promise<void>
  {
    await this.regularDatabaseService.extensionSettings.update({
      where: { extensionId: id },
      data: { versions: stringify(versions, false) }
    });
  }

  async ensureSettingsVersion(id: string, version: string): Promise<void>
  {
    const extensionSettings = await this.getPersistedSettings(id);
    if (extensionSettings !== null)
    {
      const notDefinedVersion = "";
      let versions: ExtensionSettingsVersions = { current: notDefinedVersion, upgraded: false };
      if (extensionSettings.versions !== null)
      {
        try
        {
          versions = JSON.parse(extensionSettings.versions);
        }
        catch (error)
        {
        }
      }
      const currentVersion = versions.current;
      if (currentVersion !== version)
      {
        await this.updatePersistedSettings(id, {
          previous: currentVersion !== notDefinedVersion ? currentVersion : undefined,
          current: version,
          upgraded: false
        });
      }
    }
    else
    {
      await this.regularDatabaseService.extensionSettings.create({
        data: {
          extensionId: id,
          versions: stringify({ current: version, upgraded: false })
        }
      });
    }
  }

  async getSettings(id: string): Promise<ExtensionSettings>
  {
    logger.info(`Getting the settings of the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    const entity = await this.getPersistedSettings(id);
    const value = entity?.value == null ? {} : entity.value;
    return new ExtensionSettings(value as Json);
  }

  async setSettings(id: string, settings: ExtensionSettings): Promise<void>
  {
    logger.info(`Setting the settings of the extension with id '${id}'`);
    const extension = await this.extensionRegistry.getOrThrow(id);
    const value = settings.value;
    const withStrippedUiPropertiesExtensionSettings = deepCopy(extension.settings);
    const uiProperties = stripAndExtractParametersUiProperties(withStrippedUiPropertiesExtensionSettings);
    addJsonSchemaAdditionalProperties(withStrippedUiPropertiesExtensionSettings);
    try
    {
      validateSchema(computeAjv(), withStrippedUiPropertiesExtensionSettings, value);
      checkUiProperties(uiProperties);
    }
    catch (error)
    {
      parametersChecker.throwBadParameter("settings", stringify(settings, false), `it does not comply with the settings JSON schema. Reason: '${(error as Error).message}'`);
    }
    await this.persistAndNotifySettingsIfChanged(id, value);
  }

  async resetSettings(id: string): Promise<ExtensionSettings>
  {
    logger.info(`Resets the settings of the extension with id '${id}'`);
    const extension = await this.extensionRegistry.getOrThrow(id);
    const withStrippedUiPropertiesExtensionSettings = extension.settings;
    stripAndExtractParametersUiProperties(withStrippedUiPropertiesExtensionSettings);
    const value = computeDefaultValueFromSchema(withStrippedUiPropertiesExtensionSettings);
    await this.persistAndNotifySettingsIfChanged(id, value);
    return new ExtensionSettings(value);
  }

  private async persistAndNotifySettingsIfChanged(id: string, value: Json): Promise<void>
  {
    const existing = await this.getPersistedSettings(id);
    if (existing !== null && existing.value !== null && canonicalizeJson(existing.value) === canonicalizeJson(value))
    {
      return;
    }
    const objectValue = { extensionId: id, value: value as Prisma.InputJsonValue };
    await this.regularDatabaseService.extensionSettings.upsert({
      where: { extensionId: id },
      create: objectValue,
      update: objectValue
    });
    // We indicate to the extension that its settings have changed so that it can take action
    this.notifierService.emit<boolean>(EventEntity.Extension, ExtensionEventAction.Settings, undefined, { id, value }, id, (isSuccess: boolean) =>
    {
      if (isSuccess === true)
      {
        this.onSettingsApplied?.(id);
      }
    });
  }

  async deleteForExtension(id: string): Promise<void>
  {
    if ((await this.getPersistedSettings(id)) !== null)
    {
      await this.regularDatabaseService.extensionSettings.delete({ where: { extensionId: id } });
    }
  }

}
