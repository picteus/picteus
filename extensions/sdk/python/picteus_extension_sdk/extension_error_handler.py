from __future__ import annotations

import asyncio
import logging
from typing import Any, Callable, Dict, Optional, TYPE_CHECKING, Union

from picteus_extension_sdk.api_helper.extension_api_helper import ExtensionApiHelper
from picteus_extension_sdk.errors import ExtensionError, InstructionReturnedError
from picteus_extension_sdk.generated.front_end_intents import IntentToast, IntentToastType, ToastIntent
from picteus_extension_sdk.generated.sdk_models import (
    EventName,
    ExtensionChannel,
    ExtensionErrorDiagnostic,
    ExtensionErrorToastType,
    InstructionReturnedErrorCause,
    LogLevel
)
from picteus_ws_client import (
    Diagnostic,
    DiagnosticConcern,
    DiagnosticSeverity,
    KeyedDiagnostic
)

if TYPE_CHECKING:
    from picteus_extension_sdk.picteus_extension import Communicator, _MessageSender


class ExtensionErrorHandler:
    """Internal coordinator handling callback and event errors, diagnostics, and toasts."""

    _INTENT_TOAST_TYPES: Dict[ExtensionErrorToastType, IntentToastType] = {
        "info": IntentToastType.INFO,
        "cancel": IntentToastType.CANCEL,
        "error": IntentToastType.ERROR
    }

    @staticmethod
    def _build_diagnostic_fields(
            diagnostic: ExtensionErrorDiagnostic,
            default_title: str,
            default_explanation: str
    ) -> Dict[str, Any]:
        return {
            "severity": diagnostic.get("severity") or DiagnosticSeverity.ERROR,
            "concern": diagnostic["concern"],
            "title": diagnostic.get("title") or default_title,
            "explanation": diagnostic.get("explanation") or default_explanation,
            "action": diagnostic.get("action")
        }

    @staticmethod
    def _to_diagnostic(
            diagnostic: ExtensionErrorDiagnostic,
            default_title: str,
            default_explanation: str
    ) -> Diagnostic:
        return Diagnostic(
            **ExtensionErrorHandler._build_diagnostic_fields(diagnostic, default_title, default_explanation))

    @staticmethod
    def _to_keyed_diagnostic(
            diagnostic: ExtensionErrorDiagnostic,
            default_key: str,
            default_title: str,
            default_explanation: str
    ) -> KeyedDiagnostic:
        return KeyedDiagnostic(
            key=diagnostic.get("key") or default_key,
            **ExtensionErrorHandler._build_diagnostic_fields(diagnostic, default_title, default_explanation)
        )

    def __init__(
            self,
            extension_api_helper: ExtensionApiHelper,
            logger: logging.Logger,
            describe_extension: Callable[[], str]
    ) -> None:
        self._extension_api_helper: ExtensionApiHelper = extension_api_helper
        self._logger: logging.Logger = logger
        self._describe_extension: Callable[[], str] = describe_extension

    async def handle_event_error(
            self,
            name_or_channel: Union[EventName, ExtensionChannel],
            communicator: Communicator,
            queue: asyncio.Queue,
            sender: _MessageSender,
            exception: Exception
    ) -> bool:
        if isinstance(exception, InstructionReturnedError) and exception.reason == InstructionReturnedErrorCause.CANCEL:
            self._logger.debug(
                f"The handling of the event on channel '{name_or_channel}' for the {self._describe_extension()} was cancelled. Reason: '{str(exception)}'"
            )
            return True

        self._logger.exception(f"An error occurred during the handling of the event on channel '{name_or_channel}'")
        is_run_command: bool = name_or_channel == EventName.IMAGE_RUN_COMMAND or name_or_channel == EventName.PROCESS_RUN_COMMAND

        if isinstance(exception, ExtensionError) and is_run_command and exception.toast is not None:
            toast_type: IntentToastType = ExtensionErrorHandler._INTENT_TOAST_TYPES.get(
                exception.toast.get("type", "error"),
                IntentToastType.ERROR
            )
            toast_title: Optional[str] = exception.toast.get("title")
            toast_subtitle: str = exception.toast.get("subtitle") or str(exception)
            toast = IntentToast(type=toast_type, title=toast_title, subtitle=toast_subtitle)
            queue.put_nowait({"sender": sender, "type": "intent", "intent": ToastIntent(toast=toast)})
            return False

        log_level: LogLevel = (
            "warn"
            if isinstance(exception, ExtensionError)
               and exception.diagnostic is not None
               and exception.diagnostic.get("severity") == DiagnosticSeverity.WARNING
            else "error"
        )
        communicator.send_log(f"The handling of the event failed. Reason: '{str(exception)}'", log_level)
        return False

    async def report_callback_error(
            self,
            title: str,
            exception: Exception,
            *,
            default_diagnostic_key: Optional[str] = None
    ) -> None:
        error_diagnostic: Optional[ExtensionErrorDiagnostic] = (
            exception.diagnostic if isinstance(exception, ExtensionError) else None
        )
        if error_diagnostic is not None and default_diagnostic_key is not None:
            await self._extension_api_helper.add_diagnostic(
                ExtensionErrorHandler._to_keyed_diagnostic(error_diagnostic, default_diagnostic_key, title,
                                                           str(exception))
            )
            return

        if error_diagnostic is not None:
            diagnostic = ExtensionErrorHandler._to_diagnostic(error_diagnostic, title, str(exception))
        else:
            diagnostic = Diagnostic(
                severity=DiagnosticSeverity.ERROR,
                concern=DiagnosticConcern.RUNTIME,
                title=title,
                explanation=str(exception)
            )
        await self._extension_api_helper.set_report([diagnostic])
