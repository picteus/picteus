import { Injectable, OnModuleDestroy } from "@nestjs/common";

import { logger } from "../logger";
import { plainToInstanceViaJSON } from "../utils";
import {
  Diagnostic,
  DiagnosticConcern,
  DiagnosticOrigin,
  DiagnosticSeverity,
  ExtensionDiagnostic,
  ExtensionInformation,
  ExtensionReport,
  FieldLengths,
  KeyedDiagnostic,
  Report
} from "../dtos/app.dtos";
import { ExtensionRegistry } from "./extensionRegistry";
import { ExtensionConnectionRegistry } from "./extensionConnectionRegistry";
import { ExtensionSettingsService } from "./extensionSettingsService";
import { EventEntity, ExtensionEventAction, NotifierService } from "./notifierService";
import { parametersChecker, StringNature } from "./utils/parametersChecker";


interface StoredExtensionReport
{
  readonly information?: ExtensionInformation;
  readonly reportDiagnostics: ExtensionDiagnostic[];
  readonly executionDiagnostics: ExtensionDiagnostic[];
  readonly date: number;
}

@Injectable()
export class ExtensionReportService implements OnModuleDestroy
{

  private readonly perExtensionIdReportsMap: Map<string, StoredExtensionReport> = new Map<string, StoredExtensionReport>();

  private readonly perExtensionIdPendingAssessmentMap: Set<string> = new Set<string>();

  constructor(private readonly extensionRegistry: ExtensionRegistry, private readonly extensionConnectionRegistry: ExtensionConnectionRegistry, private readonly extensionSettingsService: ExtensionSettingsService, private readonly notifierService: NotifierService)
  {
    logger.debug("Instantiating an ExtensionReportService");
  }

  onModuleDestroy(): void
  {
    logger.debug("Destroying an ExtensionReportService");
    this.perExtensionIdReportsMap.clear();
    this.perExtensionIdPendingAssessmentMap.clear();
    logger.debug("Destroyed an ExtensionReportService");
  }

  async listReports(): Promise<ExtensionReport[]>
  {
    logger.debug("Listing reports across all extensions");
    const items: ExtensionReport[] = [];
    for (const manifest of await this.extensionRegistry.list(false, true))
    {
      const stored = this.perExtensionIdReportsMap.get(manifest.id);
      if (stored !== undefined)
      {
        items.push(this.toExtensionReport(manifest.id, stored));
      }
    }
    return items;
  }

  async setReport(id: string, report: Report): Promise<ExtensionReport>
  {
    logger.info(`Setting the report for the extension with id '${id}' (${report.information === undefined ? "without" : "with"} information and ${report.diagnostics.length} report diagnostic(s))`);
    this.extensionRegistry.checkExists(id);
    if (report.information !== undefined)
    {
      parametersChecker.checkString("information.content", report.information.content, FieldLengths.l4k, StringNature.Free);
    }
    if (Array.isArray(report.diagnostics) === false)
    {
      parametersChecker.throwBadParameter("diagnostics", report.diagnostics, "it must be an array");
    }
    if (report.diagnostics.length > ExtensionDiagnostic.PER_EXTENSION_REPORT_DIAGNOSTICS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The report diagnostics exceed the maximum amount of items, which is ${ExtensionDiagnostic.PER_EXTENSION_REPORT_DIAGNOSTICS_MAXIMUM}`);
    }

    const allowedSeverities = Object.values(DiagnosticSeverity);
    const allowedConcerns = Object.values(DiagnosticConcern);
    for (let index = 0; index < report.diagnostics.length; index++)
    {
      this.validateDiagnosticFields(report.diagnostics[index], `diagnostics[${index}]`, allowedSeverities, allowedConcerns);
    }

    const now = Date.now();
    const existing = this.perExtensionIdReportsMap.get(id);
    const existingReportDiagnostics = existing?.reportDiagnostics ?? [];
    const existingExecutionDiagnostics = existing?.executionDiagnostics ?? [];

    let hasChanged = false;

    let nextInformation: ExtensionInformation | undefined;
    if (report.information !== undefined)
    {
      if (existing?.information !== undefined && existing.information.content === report.information.content)
      {
        nextInformation = existing.information;
      }
      else
      {
        nextInformation = plainToInstanceViaJSON(ExtensionInformation, {
          extensionId: id,
          content: report.information.content,
          date: now
        });
        hasChanged = true;
      }
    }
    else if (existing?.information !== undefined)
    {
      hasChanged = true;
    }

    const matchedPreviousIndices = new Set<number>();
    const nextReportDiagnostics: ExtensionDiagnostic[] = [];
    for (const diagnostic of report.diagnostics)
    {
      let matchedIndex = -1;
      for (let previousIndex = 0; previousIndex < existingReportDiagnostics.length; previousIndex++)
      {
        if (matchedPreviousIndices.has(previousIndex) === true)
        {
          continue;
        }
        const previousDiagnostic = existingReportDiagnostics[previousIndex];
        if (previousDiagnostic.severity === diagnostic.severity && previousDiagnostic.concern === diagnostic.concern && previousDiagnostic.title === diagnostic.title)
        {
          matchedIndex = previousIndex;
          break;
        }
      }

      if (matchedIndex !== -1)
      {
        matchedPreviousIndices.add(matchedIndex);
        const previousDiagnostic = existingReportDiagnostics[matchedIndex];
        const isIdentical = previousDiagnostic.explanation === diagnostic.explanation && previousDiagnostic.action === diagnostic.action;
        if (isIdentical === true)
        {
          nextReportDiagnostics.push(previousDiagnostic);
        }
        else
        {
          nextReportDiagnostics.push(this.toDtoExtensionDiagnostic(id, DiagnosticOrigin.Report, diagnostic, undefined, previousDiagnostic.creationDate, now));
          hasChanged = true;
        }
      }
      else
      {
        nextReportDiagnostics.push(this.toDtoExtensionDiagnostic(id, DiagnosticOrigin.Report, diagnostic, undefined, now, now));
        hasChanged = true;
      }
    }

    if (nextReportDiagnostics.length !== existingReportDiagnostics.length)
    {
      hasChanged = true;
    }

    const isPendingAssessment = this.perExtensionIdPendingAssessmentMap.delete(id);
    const shouldUpdateDateAndEmit = existing === undefined || hasChanged === true || isPendingAssessment === true;
    const nextDate = shouldUpdateDateAndEmit === true ? now : existing.date;
    const nextStored: StoredExtensionReport =
      {
        information: nextInformation,
        reportDiagnostics: nextReportDiagnostics,
        executionDiagnostics: existingExecutionDiagnostics,
        date: nextDate
      };
    this.perExtensionIdReportsMap.set(id, nextStored);
    if (shouldUpdateDateAndEmit === true)
    {
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Report, undefined, { id });
    }
    return this.toExtensionReport(id, nextStored);
  }

  async addDiagnostics(id: string, diagnostics: KeyedDiagnostic[]): Promise<ExtensionDiagnostic[]>
  {
    logger.info(`Adding ${diagnostics.length} execution diagnostic(s) for the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    if (diagnostics.length === 0)
    {
      parametersChecker.throwBadParameterError("The diagnostics must contain at least one item when adding");
    }
    if (diagnostics.length > ExtensionDiagnostic.PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The execution diagnostics exceed the maximum amount of items, which is ${ExtensionDiagnostic.PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM}`);
    }

    const allowedSeverities = Object.values(DiagnosticSeverity);
    const allowedConcerns = Object.values(DiagnosticConcern);
    const seenKeys = new Set<string>();
    for (let index = 0; index < diagnostics.length; index++)
    {
      const diagnostic = diagnostics[index];
      this.validateDiagnosticFields(diagnostic, `[${index}]`, allowedSeverities, allowedConcerns);
      parametersChecker.checkString(`[${index}].key`, diagnostic.key, FieldLengths.l64, StringNature.TechnicalRelaxed, false);
      if (seenKeys.has(diagnostic.key) === true)
      {
        parametersChecker.throwBadParameterError("The diagnostics contain duplicate keys");
      }
      seenKeys.add(diagnostic.key);
    }

    const now = Date.now();
    const existing = this.perExtensionIdReportsMap.get(id);
    // We build the candidate list in memory before mutating stored diagnostics so cap failures remain atomic
    const candidateExecutionDiagnostics: ExtensionDiagnostic[] = [ ...(existing?.executionDiagnostics ?? []) ];
    let hasChanged = false;

    for (const diagnostic of diagnostics)
    {
      const existingIndex = candidateExecutionDiagnostics.findIndex(existingDiagnostic => existingDiagnostic.key === diagnostic.key);
      if (existingIndex !== -1)
      {
        const existingDiagnostic = candidateExecutionDiagnostics[existingIndex];
        const isIdentical =
          existingDiagnostic.severity === diagnostic.severity &&
          existingDiagnostic.concern === diagnostic.concern &&
          existingDiagnostic.title === diagnostic.title &&
          existingDiagnostic.explanation === diagnostic.explanation &&
          existingDiagnostic.action === diagnostic.action;
        if (isIdentical === false)
        {
          candidateExecutionDiagnostics[existingIndex] = this.toDtoExtensionDiagnostic(
            id,
            DiagnosticOrigin.Execution,
            diagnostic,
            diagnostic.key,
            existingDiagnostic.creationDate,
            now
          );
          hasChanged = true;
        }
      }
      else
      {
        candidateExecutionDiagnostics.push(this.toDtoExtensionDiagnostic(
          id,
          DiagnosticOrigin.Execution,
          diagnostic,
          diagnostic.key,
          now,
          now
        ));
        hasChanged = true;
      }
    }

    if (candidateExecutionDiagnostics.length > ExtensionDiagnostic.PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The execution diagnostics exceed the maximum amount of items, which is ${ExtensionDiagnostic.PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM}`);
    }

    const nextDate = hasChanged === true || existing === undefined ? now : existing.date;
    this.perExtensionIdReportsMap.set(id, {
      information: existing?.information,
      reportDiagnostics: existing?.reportDiagnostics ?? [],
      executionDiagnostics: candidateExecutionDiagnostics,
      date: nextDate
    });
    if (hasChanged === true)
    {
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Report, undefined, { id });
    }
    return [ ...candidateExecutionDiagnostics ];
  }

  async deleteDiagnostics(id: string, key?: string, concern?: DiagnosticConcern): Promise<void>
  {
    logger.info(`Deleting execution diagnostics for the extension with id '${id}'${key === undefined ? "" : ` with key '${key}'`}${concern === undefined ? "" : ` with concern '${concern}'`}`);
    this.extensionRegistry.checkExists(id);
    parametersChecker.checkString("key", key, FieldLengths.l64, StringNature.TechnicalRelaxed, true);
    const allowedConcerns = Object.values(DiagnosticConcern);
    if (concern !== undefined && allowedConcerns.includes(concern) === false)
    {
      parametersChecker.throwBadParameter("concern", concern, `it must be one of ${parametersChecker.stringify(allowedConcerns)}`);
    }

    const existing = this.perExtensionIdReportsMap.get(id);
    if (existing === undefined || existing.executionDiagnostics.length === 0)
    {
      return;
    }

    const remainingExecutionDiagnostics = (key === undefined && concern === undefined)
      ? []
      : existing.executionDiagnostics.filter(diagnostic =>
      {
        const isMatchingKey = key === undefined || diagnostic.key === key;
        const isMatchingConcern = concern === undefined || diagnostic.concern === concern;
        return (isMatchingKey && isMatchingConcern) === false;
      });

    if (remainingExecutionDiagnostics.length === existing.executionDiagnostics.length)
    {
      return;
    }

    if (existing.information === undefined && existing.reportDiagnostics.length === 0 && remainingExecutionDiagnostics.length === 0)
    {
      this.perExtensionIdReportsMap.delete(id);
    }
    else
    {
      this.perExtensionIdReportsMap.set(id, {
        information: existing.information,
        reportDiagnostics: existing.reportDiagnostics,
        executionDiagnostics: remainingExecutionDiagnostics,
        date: Date.now()
      });
    }
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Report, undefined, { id });
  }

  async assess(id: string): Promise<ExtensionReport>
  {
    logger.info(`Requesting assessment for the extension with id '${id}'`);
    this.extensionRegistry.checkExists(id);
    this.extensionRegistry.checkNotPaused(id);
    this.extensionConnectionRegistry.checkConnected(id);
    const settings = await this.extensionSettingsService.getSettings(id);
    this.perExtensionIdPendingAssessmentMap.add(id);
    try
    {
      await this.notifierService.emitAndWait<boolean>(
        EventEntity.Extension,
        ExtensionEventAction.Assess,
        undefined,
        { id, value: settings.value },
        id,
        `the extension with id '${id}' to complete its assessment`
      );
    }
    finally
    {
      this.perExtensionIdPendingAssessmentMap.delete(id);
    }
    const stored = this.perExtensionIdReportsMap.get(id);
    if (stored === undefined)
    {
      parametersChecker.throwInternalError(`The extension with id '${id}' completed its assessment without publishing a report`);
    }
    return this.toExtensionReport(id, stored);
  }

  clear(id: string, shouldEmitEvents: boolean): void
  {
    this.perExtensionIdPendingAssessmentMap.delete(id);
    const hasDeletedReport = this.perExtensionIdReportsMap.delete(id);
    if (shouldEmitEvents === true && hasDeletedReport === true)
    {
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Report, undefined, { id });
    }
  }

  private validateDiagnosticFields(diagnostic: Diagnostic, pathPrefix: string, allowedSeverities: DiagnosticSeverity[], allowedConcerns: DiagnosticConcern[]): void
  {
    if (allowedSeverities.includes(diagnostic.severity) === false)
    {
      parametersChecker.throwBadParameter(`${pathPrefix}.severity`, diagnostic.severity, `it must be one of ${parametersChecker.stringify(allowedSeverities)}`);
    }
    if (allowedConcerns.includes(diagnostic.concern) === false)
    {
      parametersChecker.throwBadParameter(`${pathPrefix}.concern`, diagnostic.concern, `it must be one of ${parametersChecker.stringify(allowedConcerns)}`);
    }
    parametersChecker.checkString(`${pathPrefix}.title`, diagnostic.title, FieldLengths.l128, StringNature.Free);
    parametersChecker.checkString(`${pathPrefix}.explanation`, diagnostic.explanation, FieldLengths.l4k, StringNature.Free, true);
    parametersChecker.checkString(`${pathPrefix}.action`, diagnostic.action, FieldLengths.l1k, StringNature.Free, true);
  }

  private toDtoExtensionDiagnostic(
    extensionId: string,
    origin: DiagnosticOrigin,
    diagnostic: Diagnostic,
    key: string | undefined,
    creationDate: number,
    updateDate: number
  ): ExtensionDiagnostic
  {
    return plainToInstanceViaJSON(ExtensionDiagnostic, {
      ...diagnostic,
      extensionId,
      origin,
      key,
      creationDate,
      updateDate
    });
  }

  private toExtensionReport(extensionId: string, stored: StoredExtensionReport): ExtensionReport
  {
    return plainToInstanceViaJSON(ExtensionReport, {
      extensionId,
      information: stored.information,
      diagnostics: [ ...stored.reportDiagnostics, ...stored.executionDiagnostics ],
      date: stored.date
    });
  }

}
