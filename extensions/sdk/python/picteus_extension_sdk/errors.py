from __future__ import annotations

from typing import Optional, Union

from picteus_extension_sdk.generated.sdk_models import (
    ExtensionErrorDiagnostic,
    ExtensionErrorToast,
    InstructionReturnedErrorCause
)
from picteus_ws_client import GenerationErrorCode


class PicteusError(Exception):
    """Root base exception for all Picteus extension SDK errors."""

    def __init__(self, message: str, *, cause: Optional[BaseException] = None) -> None:
        super().__init__(message)
        if cause is not None:
            self.__cause__ = cause


class HostError(PicteusError):
    """Inbound error raised by the SDK when a request to Picteus fails or is cancelled."""


class InstructionReturnedError(HostError):
    """Inbound error raised by Communicator.launch_intent when the host cancels or rejects an intent."""

    def __init__(
            self,
            message: str,
            reason: InstructionReturnedErrorCause,
            *,
            cause: Optional[BaseException] = None
    ) -> None:
        super().__init__(message, cause=cause)
        self.reason: InstructionReturnedErrorCause = reason


class ExtensionError(PicteusError):
    """Outbound error raised by extension callbacks with optional diagnostic and toast directives."""

    def __init__(
            self,
            message: str,
            *,
            diagnostic: Optional[ExtensionErrorDiagnostic] = None,
            toast: Optional[ExtensionErrorToast] = None,
            cause: Optional[BaseException] = None
    ) -> None:
        super().__init__(message, cause=cause)
        self.diagnostic: Optional[ExtensionErrorDiagnostic] = diagnostic
        self.toast: Optional[ExtensionErrorToast] = toast


class CommandError(ExtensionError):
    """Outbound error raised from command handlers to surface a user-facing toast."""

    def __init__(
            self,
            error: Union[str, Exception],
            *,
            diagnostic: Optional[ExtensionErrorDiagnostic] = None,
            toast: Optional[ExtensionErrorToast] = None,
            cause: Optional[BaseException] = None
    ) -> None:
        message: str = str(error) if isinstance(error, Exception) else error
        resolved_cause: Optional[BaseException] = cause if cause is not None else (
            error if isinstance(error, Exception) else None)
        resolved_toast: ExtensionErrorToast = toast if toast is not None else {"type": "error"}
        super().__init__(message, diagnostic=diagnostic, toast=resolved_toast, cause=resolved_cause)


class GenerationError(ExtensionError):
    """Outbound error raised by generation handlers with a normalized GenerationErrorCode."""

    def __init__(
            self,
            code: GenerationErrorCode,
            message: str,
            *,
            diagnostic: Optional[ExtensionErrorDiagnostic] = None,
            toast: Optional[ExtensionErrorToast] = None,
            cause: Optional[BaseException] = None
    ) -> None:
        super().__init__(message, diagnostic=diagnostic, toast=toast, cause=cause)
        self.code: GenerationErrorCode = code


class CallbackNotImplementedError(ExtensionError, NotImplementedError):
    """Outbound error raised when an extension subscribes to a callback without implementing it."""

    def __init__(
            self,
            callback_name: str,
            extension_description: str,
            *,
            diagnostic: Optional[ExtensionErrorDiagnostic] = None,
            toast: Optional[ExtensionErrorToast] = None,
            cause: Optional[BaseException] = None
    ) -> None:
        super().__init__(
            f"The {extension_description} does not implement {callback_name}()",
            diagnostic=diagnostic,
            toast=toast,
            cause=cause
        )
        self.callback_name: str = callback_name


__all__ = [
    "CallbackNotImplementedError",
    "CommandError",
    "ExtensionError",
    "GenerationError",
    "HostError",
    "InstructionReturnedError",
    "PicteusError"
]
