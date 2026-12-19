import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";

import * as sdkExports from "../dist/index.js";
import {
  ApiCallError,
  CallbackNotImplementedError,
  CommandError,
  DiagnosticConcern,
  DiagnosticSeverity,
  EventName,
  ExtensionDiagnosticKey,
  ExtensionError,
  GenerationError,
  GenerationErrorCode,
  HostError,
  InstructionReturnedError,
  InstructionReturnedErrorCause,
  IntentToastType,
  PicteusError
} from "../dist/index.js";
import {
  AUTHENTICATION_ERROR_TITLE,
  createMockApiHelperContext,
  createMockCommunicator,
  createMockLogger,
  createTestErrorHandler,
  EXTENSION_DESCRIPTION,
  HTTP_BAD_GATEWAY_STATUS,
  INVALID_API_KEY_MESSAGE,
  UNAVAILABLE_ERROR_CODE
} from "./testHelpers.js";


describe("PicteusError hierarchy", () =>
{
  
  it("preserves inheritance, cause chaining, message extraction, and public barrel exports", (): void =>
  {
    const rootCause = new Error("Underlying network error");
    const apiCallError = new ApiCallError({
      message: `HTTP ${HTTP_BAD_GATEWAY_STATUS}`,
      status: HTTP_BAD_GATEWAY_STATUS,
      code: UNAVAILABLE_ERROR_CODE
    }, rootCause);
    assert.ok(apiCallError instanceof HostError);
    assert.ok(apiCallError instanceof PicteusError);
    assert.equal(apiCallError.name, "ApiCallError");
    assert.equal(apiCallError.cause, rootCause);

    const commandError = CommandError.fromError(new Error("Command failed"));
    assert.ok(commandError instanceof ExtensionError);
    assert.deepEqual(commandError.toast, { type: "error" });

    const generationError = new GenerationError(GenerationErrorCode.Quota, "No credits left");
    assert.ok(generationError instanceof ExtensionError);

    const callbackName = "onGenerateImage";
    const notImplementedError = new CallbackNotImplementedError(callbackName, EXTENSION_DESCRIPTION);
    assert.ok(notImplementedError instanceof ExtensionError);
    assert.ok(notImplementedError.message.includes(`${callbackName}()`));

    const extractedErrorMessage = "boom";
    const extractedPlainMessage = "plain string";
    assert.equal(PicteusError.extractMessage(new Error(extractedErrorMessage)), extractedErrorMessage);
    assert.equal(PicteusError.extractMessage(extractedPlainMessage), extractedPlainMessage);

    for (const exportedSymbol of [
      "PicteusError",
      "HostError",
      "ApiCallError",
      "InstructionReturnedError",
      "ExtensionError",
      "CommandError",
      "GenerationError",
      "CallbackNotImplementedError",
      "ApiHelper",
      "PicteusExtension"
    ])
    {
      assert.ok(exportedSymbol in sdkExports, `Expected public export '${exportedSymbol}'`);
    }
  });

});

describe("ExtensionErrorHandler", () =>
{

  it("treats InstructionReturnedError with Cancel cause as a benign debug event", async (): Promise<void> =>
  {
    const apiContext = createMockApiHelperContext();
    const { logger, debugMessages, errorMessages } = createMockLogger();
    const { communicator, logs, intents } = createMockCommunicator();
    const errorHandler = createTestErrorHandler(apiContext, logger);

    const isHandledAsCancel = await errorHandler.handleEventError(
      EventName.ImageRunCommand,
      communicator,
      new InstructionReturnedError("User dismissed dialog", InstructionReturnedErrorCause.Cancel)
    );

    assert.equal(isHandledAsCancel, true);
    assert.equal(debugMessages.length, 1);
    assert.equal(errorMessages.length, 0);
    assert.equal(logs.length, 0);
    assert.equal(intents.length, 0);
  });

  it("launches toast intents for ExtensionError and CommandError on command events", async (): Promise<void> =>
  {
    const apiContext = createMockApiHelperContext();
    const { logger } = createMockLogger();
    const { communicator, logs, intents } = createMockCommunicator();
    const errorHandler = createTestErrorHandler(apiContext, logger);

    const customToastTitle = "Heads up";
    const customToastSubtitle = "Custom subtitle";
    const customToastError = new ExtensionError("Fallback subtitle", {
      toast: { type: "info", title: customToastTitle, subtitle: customToastSubtitle }
    });
    const customResult = await errorHandler.handleEventError(EventName.ImageRunCommand, communicator, customToastError);
    assert.equal(customResult, false);
    assert.equal(logs.length, 0);
    assert.deepEqual(intents[0], {
      toast: { type: IntentToastType.Info, title: customToastTitle, subtitle: customToastSubtitle }
    });

    const commandErrorMessage = "Invalid selection";
    const commandResult = await errorHandler.handleEventError(
      EventName.ProcessRunCommand,
      communicator,
      new CommandError(commandErrorMessage)
    );
    assert.equal(commandResult, false);
    assert.deepEqual(intents[1], {
      toast: { type: IntentToastType.Error, subtitle: commandErrorMessage }
    });
  });

  it("sends warn or error logs for non-toast ExtensionError and plain Error", async (): Promise<void> =>
  {
    const apiContext = createMockApiHelperContext();
    const { logger } = createMockLogger();
    const { communicator, logs, intents } = createMockCommunicator();
    const errorHandler = createTestErrorHandler(apiContext, logger);

    const warningMessage = "Minor issue";
    const warningError = new ExtensionError(warningMessage, {
      diagnostic: { concern: DiagnosticConcern.Configuration, severity: DiagnosticSeverity.Warning },
      toast: { type: "error" }
    });
    // Ignores toast on non-command events and logs at warn level
    await errorHandler.handleEventError(EventName.ImageComputeFeatures, communicator, warningError);
    assert.equal(intents.length, 0);
    assert.equal(logs[0].level, "warn");
    assert.ok(logs[0].message.includes(warningMessage));

    const fatalMessage = "Fatal failure";
    await errorHandler.handleEventError(EventName.ImageComputeFeatures, communicator, new Error(fatalMessage));
    assert.equal(logs[1].level, "error");
    assert.ok(logs[1].message.includes(fatalMessage));
  });

  it("reports callback errors via keyed diagnostic or full report", async (): Promise<void> =>
  {
    const apiContext = createMockApiHelperContext();
    const { logger } = createMockLogger();
    const errorHandler = createTestErrorHandler(apiContext, logger);

    const diagnosticAction = "Re-enter key";
    const authError = new ExtensionError(INVALID_API_KEY_MESSAGE, {
      diagnostic:
        {
          concern: DiagnosticConcern.Authentication,
          severity: DiagnosticSeverity.Error,
          title: AUTHENTICATION_ERROR_TITLE,
          action: diagnosticAction
        }
    });

    await errorHandler.reportCallbackError("AI models error", authError, ExtensionDiagnosticKey.AiModels);
    assert.equal(apiContext.calls[0].method, "extensionAddDiagnostics");
    const keyedDiagnostic = (apiContext.calls[0].arguments as {
      keyedDiagnostic: Array<{
        key: string;
        concern: DiagnosticConcern;
        title: string;
        explanation: string;
        action?: string
      }>
    }).keyedDiagnostic[0];
    assert.equal(keyedDiagnostic.key, ExtensionDiagnosticKey.AiModels);
    assert.equal(keyedDiagnostic.concern, DiagnosticConcern.Authentication);
    assert.equal(keyedDiagnostic.title, AUTHENTICATION_ERROR_TITLE);
    assert.equal(keyedDiagnostic.explanation, INVALID_API_KEY_MESSAGE);
    assert.equal(keyedDiagnostic.action, diagnosticAction);

    apiContext.calls.length = 0;
    await errorHandler.reportCallbackError("Setup failure", authError);
    assert.equal(apiContext.calls[0].method, "extensionSetReport");
    const reportDiagnostic = (apiContext.calls[0].arguments as {
      report: { diagnostics: Array<{ concern: DiagnosticConcern; title: string }> }
    }).report.diagnostics[0];
    assert.equal(reportDiagnostic.concern, DiagnosticConcern.Authentication);
    assert.equal(reportDiagnostic.title, AUTHENTICATION_ERROR_TITLE);

    apiContext.calls.length = 0;
    const unexpectedFailureTitle = "Unexpected failure";
    const crashMessage = "Crash";
    await errorHandler.reportCallbackError(unexpectedFailureTitle, new Error(crashMessage));
    assert.equal(apiContext.calls[0].method, "extensionSetReport");
    const defaultDiagnostic = (apiContext.calls[0].arguments as {
      report: {
        diagnostics: Array<{
          severity: DiagnosticSeverity;
          concern: DiagnosticConcern;
          title: string;
          explanation: string
        }>
      }
    }).report.diagnostics[0];
    assert.equal(defaultDiagnostic.severity, DiagnosticSeverity.Error);
    assert.equal(defaultDiagnostic.concern, DiagnosticConcern.Runtime);
    assert.equal(defaultDiagnostic.title, unexpectedFailureTitle);
    assert.equal(defaultDiagnostic.explanation, crashMessage);
  });

});
