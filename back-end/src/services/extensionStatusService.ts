import { Injectable, OnModuleDestroy } from "@nestjs/common";

import { logger } from "../logger";
import { plainToInstanceViaJSON } from "../utils";
import {
  Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  ExtensionDiagnostic,
  ExtensionInformation,
  FieldLengths,
  Information
} from "../dtos/app.dtos";
import { ExtensionRegistry } from "./extensionRegistry";
import { EventEntity, ExtensionEventAction, NotifierService } from "./notifierService";
import { parametersChecker, StringNature } from "./utils/parametersChecker";


@Injectable()
export class ExtensionStatusService implements OnModuleDestroy
{

  private readonly perExtensionIdInformation: Map<string, ExtensionInformation> = new Map<string, ExtensionInformation>();

  private readonly perExtensionIdDiagnostics: Map<string, ExtensionDiagnostic[]> = new Map<string, ExtensionDiagnostic[]>();

  constructor(private readonly extensionRegistry: ExtensionRegistry, private readonly notifierService: NotifierService)
  {
    logger.debug("Instantiating an ExtensionStatusService");
  }

  onModuleDestroy(): void
  {
    logger.debug("Destroying an ExtensionStatusService");
    this.perExtensionIdInformation.clear();
    this.perExtensionIdDiagnostics.clear();
    logger.debug("Destroyed an ExtensionStatusService");
  }

  async listInformation(): Promise<ExtensionInformation[]>
  {
    logger.debug("Listing information across all extensions");
    const items: ExtensionInformation[] = [];
    for (const manifest of await this.extensionRegistry.list(false, true))
    {
      const information = this.perExtensionIdInformation.get(manifest.id);
      if (information !== undefined)
      {
        items.push(information);
      }
    }
    return items;
  }

  async setInformation(id: string, information: Information): Promise<ExtensionInformation>
  {
    logger.info(`Setting the information for the extension with id '${id}'`);
    this.checkExtensionExists(id);
    parametersChecker.checkString("content", information.content, FieldLengths.l4k, StringNature.Free);
    const extensionInformation = plainToInstanceViaJSON(ExtensionInformation, {
      extensionId: id,
      content: information.content,
      date: Date.now()
    });
    this.perExtensionIdInformation.set(id, extensionInformation);
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Information, undefined, { id });
    return extensionInformation;
  }

  async deleteInformation(id: string): Promise<void>
  {
    logger.info(`Deleting the information of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    if (this.perExtensionIdInformation.delete(id) === true)
    {
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Information, undefined, { id });
    }
  }

  async listDiagnostics(): Promise<ExtensionDiagnostic[]>
  {
    logger.debug("Listing diagnostics across all extensions");
    const items: ExtensionDiagnostic[] = [];
    for (const manifest of await this.extensionRegistry.list(false, true))
    {
      const diagnostics = this.perExtensionIdDiagnostics.get(manifest.id);
      if (diagnostics !== undefined)
      {
        items.push(...diagnostics);
      }
    }
    return items;
  }

  async setDiagnostics(id: string, diagnostics: Diagnostic[], isAppend: boolean): Promise<ExtensionDiagnostic[]>
  {
    logger.info(`${isAppend === true ? "Appending" : "Setting"} ${diagnostics.length} diagnostic(s) for the extension with id '${id}'`);
    this.checkExtensionExists(id);
    if (isAppend === true && diagnostics.length === 0)
    {
      parametersChecker.throwBadParameterError("The diagnostics must contain at least one item when appending");
    }
    if (diagnostics.length > ExtensionDiagnostic.PER_EXTENSION_DIAGNOSTICS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The diagnostics exceed the maximum amount of items, which is ${ExtensionDiagnostic.PER_EXTENSION_DIAGNOSTICS_MAXIMUM}`);
    }

    const allowedSeverities = Object.values(DiagnosticSeverity);
    const allowedConcerns = Object.values(DiagnosticConcern);
    const seenKeys = new Set<string>();
    for (let index = 0; index < diagnostics.length; index++)
    {
      const diagnostic = diagnostics[index];
      if (allowedSeverities.includes(diagnostic.severity) === false)
      {
        parametersChecker.throwBadParameter(`[${index}].severity`, diagnostic.severity, `it must be one of ${parametersChecker.stringify(allowedSeverities)}`);
      }
      if (allowedConcerns.includes(diagnostic.concern) === false)
      {
        parametersChecker.throwBadParameter(`[${index}].concern`, diagnostic.concern, `it must be one of ${parametersChecker.stringify(allowedConcerns)}`);
      }
      parametersChecker.checkString(`[${index}].title`, diagnostic.title, FieldLengths.l128, StringNature.Free);
      parametersChecker.checkString(`[${index}].key`, diagnostic.key, FieldLengths.l64, StringNature.TechnicalRelaxed, true);
      parametersChecker.checkString(`[${index}].explanation`, diagnostic.explanation, FieldLengths.l4k, StringNature.Free, true);
      parametersChecker.checkString(`[${index}].action`, diagnostic.action, FieldLengths.l64, StringNature.Free, true);
      if (diagnostic.key !== undefined)
      {
        if (seenKeys.has(diagnostic.key) === true)
        {
          parametersChecker.throwBadParameterError("The diagnostics contain duplicate keys");
        }
        seenKeys.add(diagnostic.key);
      }
    }

    function diagnosticToExtensionDto(extensionId: string, diagnostic: Diagnostic, creationDate: number, updateDate: number): ExtensionDiagnostic
    {
      return plainToInstanceViaJSON(ExtensionDiagnostic, { ...diagnostic, extensionId, creationDate, updateDate });
    }

    const now = Date.now();
    // We build the candidate list in memory before mutating stored diagnostics so cap failures remain atomic
    const updatedDiagnostics: ExtensionDiagnostic[] = isAppend === true ? [ ...(this.perExtensionIdDiagnostics.get(id) ?? []) ] : [];
    for (const diagnostic of diagnostics)
    {
      if (isAppend === true && diagnostic.key !== undefined)
      {
        const existingIndex = updatedDiagnostics.findIndex(existingDiagnostic => existingDiagnostic.key === diagnostic.key);
        if (existingIndex !== -1)
        {
          updatedDiagnostics[existingIndex] = diagnosticToExtensionDto(id, diagnostic, updatedDiagnostics[existingIndex].creationDate, now);
          continue;
        }
      }
      updatedDiagnostics.push(diagnosticToExtensionDto(id, diagnostic, now, now));
    }

    if (updatedDiagnostics.length > ExtensionDiagnostic.PER_EXTENSION_DIAGNOSTICS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The diagnostics exceed the maximum amount of items, which is ${ExtensionDiagnostic.PER_EXTENSION_DIAGNOSTICS_MAXIMUM}`);
    }

    if (updatedDiagnostics.length === 0)
    {
      this.perExtensionIdDiagnostics.delete(id);
    }
    else
    {
      this.perExtensionIdDiagnostics.set(id, updatedDiagnostics);
    }
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Diagnostics, undefined, { id });
    return [ ...updatedDiagnostics ];
  }

  async deleteDiagnostics(id: string, key?: string, concern?: DiagnosticConcern): Promise<void>
  {
    logger.info(`Deleting diagnostics for the extension with id '${id}'`);
    this.checkExtensionExists(id);
    parametersChecker.checkString("key", key, FieldLengths.l64, StringNature.TechnicalRelaxed, true);
    const allowedConcerns = Object.values(DiagnosticConcern);
    if (concern !== undefined && allowedConcerns.includes(concern) === false)
    {
      parametersChecker.throwBadParameter("concern", concern, `it must be one of ${parametersChecker.stringify(allowedConcerns)}`);
    }

    const existingDiagnostics = this.perExtensionIdDiagnostics.get(id);
    if (existingDiagnostics === undefined)
    {
      return;
    }

    const remainingDiagnostics = (key === undefined && concern === undefined)
      ? []
      : existingDiagnostics.filter(diagnostic =>
      {
        const isMatchingKey = key === undefined || diagnostic.key === key;
        const isMatchingConcern = concern === undefined || diagnostic.concern === concern;
        return (isMatchingKey && isMatchingConcern) === false;
      });

    if (remainingDiagnostics.length === existingDiagnostics.length)
    {
      return;
    }

    if (remainingDiagnostics.length === 0)
    {
      this.perExtensionIdDiagnostics.delete(id);
    }
    else
    {
      this.perExtensionIdDiagnostics.set(id, remainingDiagnostics);
    }
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Diagnostics, undefined, { id });
  }

  clear(id: string, shouldEmitEvents: boolean): void
  {
    const hasDeletedInformation = this.perExtensionIdInformation.delete(id);
    const hasDeletedDiagnostics = this.perExtensionIdDiagnostics.delete(id);
    if (shouldEmitEvents === true)
    {
      if (hasDeletedInformation === true)
      {
        this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Information, undefined, { id });
      }
      if (hasDeletedDiagnostics === true)
      {
        this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Diagnostics, undefined, { id });
      }
    }
  }

  private checkExtensionExists(id: string): void
  {
    if (this.extensionRegistry.exists(id) === false)
    {
      parametersChecker.throwBadParameter("id", id, "there is no extension with that identifier");
    }
  }

}
