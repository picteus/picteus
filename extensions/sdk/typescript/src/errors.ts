import { GenerationErrorCode } from "./picteus-ws-client";
import {
  ApiCallErrorDetails,
  ExtensionErrorDiagnostic,
  ExtensionErrorOptions,
  ExtensionErrorToast,
  InstructionReturnedErrorCause
} from "./generated/sdkModels";


export interface ExtensionErrorWithCauseOptions extends ExtensionErrorOptions
{

  readonly cause?: unknown;

}

export class PicteusError extends Error
{

  static extractMessage(error: unknown): string
  {
    return error instanceof Error ? error.message : String(error);
  }

  constructor(message: string, cause?: unknown)
  {
    super(message, cause === undefined ? undefined : { cause });
    this.name = new.target.name;
  }

}

export class HostError extends PicteusError
{

}

export class ApiCallError extends HostError
{

  constructor(readonly details: ApiCallErrorDetails, cause?: unknown)
  {
    super(details.message, cause);
  }

}

export class InstructionReturnedError extends HostError
{

  constructor(message: string, readonly reason: InstructionReturnedErrorCause, cause?: unknown)
  {
    super(message, cause);
  }

}

export class ExtensionError extends PicteusError
{

  readonly diagnostic?: ExtensionErrorDiagnostic;

  readonly toast?: ExtensionErrorToast;

  constructor(message: string, options?: ExtensionErrorWithCauseOptions)
  {
    super(message, options?.cause);
    this.diagnostic = options?.diagnostic;
    this.toast = options?.toast;
  }

}

export class CommandError extends ExtensionError
{

  static fromError(error: { readonly message: string }): CommandError
  {
    return new CommandError(error.message);
  }

  constructor(message: string, options?: ExtensionErrorWithCauseOptions)
  {
    super(message, { ...options, toast: options?.toast ?? { type: "error" } });
  }

}

export class GenerationError extends ExtensionError
{

  constructor(readonly code: GenerationErrorCode, message: string, options?: ExtensionErrorWithCauseOptions)
  {
    super(message, options);
  }

}

export class CallbackNotImplementedError extends ExtensionError
{

  constructor(readonly callbackName: string, extensionDescription: string, options?: ExtensionErrorWithCauseOptions)
  {
    super(`The ${extensionDescription} does not implement ${callbackName}()`, options);
  }

}
