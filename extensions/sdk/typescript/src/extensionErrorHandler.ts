import { type Diagnostic, DiagnosticConcern, DiagnosticSeverity, type KeyedDiagnostic } from "./picteus-ws-client";
import { IntentToastType } from "./generated/frontEndIntents";
import {
  EventName,
  ExtensionChannel,
  ExtensionErrorDiagnostic,
  ExtensionErrorToastType,
  InstructionReturnedErrorCause,
  LogLevel
} from "./generated/sdkModels";
// noinspection ES6PreferShortImport
import { ExtensionApiHelper } from "./apiHelper/extensionApiHelper";
import { ExtensionError, InstructionReturnedError, PicteusError } from "./errors";
import type { Communicator, Logger } from "./picteusExtension";


export class ExtensionErrorHandler
{

  private static readonly intentToastTypes: Record<ExtensionErrorToastType, IntentToastType> =
    {
      info: IntentToastType.Info,
      cancel: IntentToastType.Cancel,
      error: IntentToastType.Error
    };

  private static toDiagnostic(diagnostic: ExtensionErrorDiagnostic, defaultTitle: string, defaultExplanation: string): Diagnostic
  {
    return {
      severity: diagnostic.severity ?? DiagnosticSeverity.Error,
      concern: diagnostic.concern,
      title: diagnostic.title ?? defaultTitle,
      explanation: diagnostic.explanation ?? defaultExplanation,
      action: diagnostic.action
    };
  }

  private static toKeyedDiagnostic(diagnostic: ExtensionErrorDiagnostic, defaultKey: string, defaultTitle: string, defaultExplanation: string): KeyedDiagnostic
  {
    return {
      key: diagnostic.key ?? defaultKey,
      ...ExtensionErrorHandler.toDiagnostic(diagnostic, defaultTitle, defaultExplanation)
    };
  }

  constructor(private readonly extensionApiHelper: ExtensionApiHelper, private readonly logger: Logger, private readonly describeExtension: () => string)
  {
  }

  async handleEventError(nameOrChannel: EventName | ExtensionChannel, communicator: Communicator, error: unknown): Promise<boolean>
  {
    if (error instanceof InstructionReturnedError && error.reason === InstructionReturnedErrorCause.Cancel)
    {
      this.logger.debug(`The handling of the event on channel '${nameOrChannel}' for the ${this.describeExtension()} was cancelled. Reason: '${error.message}'`);
      return true;
    }

    this.logger.error(`An error occurred during the handling of the event on channel '${nameOrChannel}'`, error);
    const isCommandEvent = nameOrChannel === EventName.ImageRunCommand || nameOrChannel === EventName.ProcessRunCommand;

    if (error instanceof ExtensionError && isCommandEvent === true && error.toast !== undefined)
    {
      const toastType = ExtensionErrorHandler.intentToastTypes[error.toast.type ?? "error"];
      const subtitle = error.toast.subtitle ?? error.message;
      const toast = error.toast.title !== undefined ? {
        type: toastType,
        title: error.toast.title,
        subtitle
      } : { type: toastType, subtitle };
      void communicator.launchIntent({ toast });
      return false;
    }

    const logLevel: LogLevel = error instanceof ExtensionError && error.diagnostic?.severity === DiagnosticSeverity.Warning ? "warn" : "error";
    communicator.sendLog(`The handling of the event failed for the ${this.describeExtension()}. Reason: '${PicteusError.extractMessage(error)}'`, logLevel);
    return false;
  }

  async reportCallbackError(title: string, error: unknown, defaultDiagnosticKey?: string): Promise<void>
  {
    const errorMessage = PicteusError.extractMessage(error);
    const errorDiagnostic = error instanceof ExtensionError ? error.diagnostic : undefined;
    if (errorDiagnostic !== undefined && defaultDiagnosticKey !== undefined)
    {
      await this.extensionApiHelper.addDiagnostic(ExtensionErrorHandler.toKeyedDiagnostic(errorDiagnostic, defaultDiagnosticKey, title, errorMessage));
      return;
    }

    const diagnostic: Diagnostic = errorDiagnostic !== undefined
      ? ExtensionErrorHandler.toDiagnostic(errorDiagnostic, title, errorMessage)
      : {
        severity: DiagnosticSeverity.Error,
        concern: DiagnosticConcern.Runtime,
        title,
        explanation: errorMessage
      };
    await this.extensionApiHelper.setReport([ diagnostic ]);
  }

}
