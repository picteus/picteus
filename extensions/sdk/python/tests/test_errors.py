from __future__ import annotations

import asyncio
import unittest
from typing import Any
from unittest.mock import MagicMock

import picteus_extension_sdk
from picteus_extension_sdk.errors import (
    CallbackNotImplementedError,
    CommandError,
    ExtensionError,
    GenerationError,
    HostError,
    InstructionReturnedError,
    PicteusError
)
from picteus_extension_sdk.generated.front_end_intents import IntentToastType
from picteus_extension_sdk.generated.sdk_models import (
    EventName,
    ExtensionDiagnosticKey,
    InstructionReturnedErrorCause
)
from picteus_ws_client import (
    DiagnosticConcern,
    DiagnosticSeverity,
    GenerationErrorCode
)
from tests.test_helpers import (
    AUTHENTICATION_ERROR_TITLE,
    EXTENSION_DESCRIPTION,
    INVALID_API_KEY_MESSAGE,
    create_mock_api_helper_context,
    create_mock_communicator,
    create_test_error_handler
)


class PicteusErrorHierarchyTestCase(unittest.TestCase):
    def test_inheritance_cause_chaining_and_public_exports(self) -> None:
        root_cause_message = "Underlying network error"
        root_cause = ValueError(root_cause_message)

        instruction_error = InstructionReturnedError(
            "Cancelled by user",
            InstructionReturnedErrorCause.CANCEL,
            cause=root_cause
        )
        self.assertIsInstance(instruction_error, HostError)
        self.assertIsInstance(instruction_error, PicteusError)
        self.assertIs(instruction_error.__cause__, root_cause)

        command_from_exception = CommandError(root_cause)
        self.assertIsInstance(command_from_exception, ExtensionError)
        self.assertEqual(str(command_from_exception), root_cause_message)
        self.assertEqual(command_from_exception.toast, {"type": "error"})
        self.assertIs(command_from_exception.__cause__, root_cause)

        generation_error = GenerationError(GenerationErrorCode.QUOTA, "No credits left")
        self.assertIsInstance(generation_error, ExtensionError)

        callback_name = "on_generate_image"
        not_implemented_error = CallbackNotImplementedError(callback_name, EXTENSION_DESCRIPTION)
        self.assertIsInstance(not_implemented_error, ExtensionError)
        self.assertIsInstance(not_implemented_error, NotImplementedError)
        self.assertIn(f"{callback_name}()", str(not_implemented_error))

        for symbol in (
                "PicteusError",
                "HostError",
                "InstructionReturnedError",
                "ExtensionError",
                "CommandError",
                "GenerationError",
                "CallbackNotImplementedError",
                "ApiHelper",
                "PicteusExtension"
        ):
            self.assertTrue(hasattr(picteus_extension_sdk, symbol), f"Expected public export '{symbol}'")


class ExtensionErrorHandlerTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_instruction_cancel_is_benign_debug_event(self) -> None:
        api_context = create_mock_api_helper_context()
        error_handler, logger = create_test_error_handler(api_context)
        communicator_state = create_mock_communicator()
        queue: asyncio.Queue[Any] = asyncio.Queue()
        sender = MagicMock()

        is_handled_as_cancel = await error_handler.handle_event_error(
            EventName.IMAGE_RUN_COMMAND,
            communicator_state.communicator,
            queue,
            sender,
            InstructionReturnedError("User dismissed dialog", InstructionReturnedErrorCause.CANCEL)
        )

        self.assertTrue(is_handled_as_cancel)
        logger.debug.assert_called_once()
        logger.exception.assert_not_called()
        self.assertEqual(communicator_state.logs, [])
        self.assertTrue(queue.empty())

    async def test_command_events_launch_toast_intents_for_extension_and_command_errors(self) -> None:
        api_context = create_mock_api_helper_context()
        error_handler, _logger = create_test_error_handler(api_context)
        communicator_state = create_mock_communicator()
        queue: asyncio.Queue[Any] = asyncio.Queue()
        sender = MagicMock()

        custom_toast_title = "Heads up"
        custom_toast_subtitle = "Custom subtitle"
        custom_toast_error = ExtensionError(
            "Fallback subtitle",
            toast={"type": "info", "title": custom_toast_title, "subtitle": custom_toast_subtitle}
        )
        custom_result = await error_handler.handle_event_error(
            EventName.IMAGE_RUN_COMMAND,
            communicator_state.communicator,
            queue,
            sender,
            custom_toast_error
        )
        self.assertFalse(custom_result)
        self.assertEqual(communicator_state.logs, [])
        first_intent = queue.get_nowait()["intent"]
        self.assertEqual(first_intent.toast.type, IntentToastType.INFO)
        self.assertEqual(first_intent.toast.title, custom_toast_title)
        self.assertEqual(first_intent.toast.subtitle, custom_toast_subtitle)

        command_error_message = "Invalid selection"
        command_result = await error_handler.handle_event_error(
            EventName.PROCESS_RUN_COMMAND,
            communicator_state.communicator,
            queue,
            sender,
            CommandError(command_error_message)
        )
        self.assertFalse(command_result)
        second_intent = queue.get_nowait()["intent"]
        self.assertEqual(second_intent.toast.type, IntentToastType.ERROR)
        self.assertIsNone(second_intent.toast.title)
        self.assertEqual(second_intent.toast.subtitle, command_error_message)

    async def test_non_toast_and_plain_errors_send_logs(self) -> None:
        api_context = create_mock_api_helper_context()
        error_handler, _logger = create_test_error_handler(api_context)
        communicator_state = create_mock_communicator()
        queue: asyncio.Queue[Any] = asyncio.Queue()
        sender = MagicMock()

        warning_message = "Minor issue"
        warning_error = ExtensionError(
            warning_message,
            diagnostic={"concern": DiagnosticConcern.CONFIGURATION, "severity": DiagnosticSeverity.WARNING},
            toast={"type": "error"}
        )
        await error_handler.handle_event_error(
            EventName.IMAGE_COMPUTE_FEATURES,
            communicator_state.communicator,
            queue,
            sender,
            warning_error
        )
        self.assertTrue(queue.empty())
        self.assertEqual(communicator_state.logs[0][1], "warn")
        self.assertIn(warning_message, communicator_state.logs[0][0])

        fatal_message = "Fatal failure"
        await error_handler.handle_event_error(
            EventName.IMAGE_COMPUTE_FEATURES,
            communicator_state.communicator,
            queue,
            sender,
            RuntimeError(fatal_message)
        )
        self.assertEqual(communicator_state.logs[1][1], "error")
        self.assertIn(fatal_message, communicator_state.logs[1][0])

    async def test_report_callback_error_keyed_full_and_default_report(self) -> None:
        api_context = create_mock_api_helper_context()
        error_handler, _logger = create_test_error_handler(api_context)

        diagnostic_action = "Re-enter key"
        auth_error = ExtensionError(
            INVALID_API_KEY_MESSAGE,
            diagnostic={
                "concern": DiagnosticConcern.AUTHENTICATION,
                "severity": DiagnosticSeverity.ERROR,
                "title": AUTHENTICATION_ERROR_TITLE,
                "action": diagnostic_action
            }
        )

        await error_handler.report_callback_error(
            "AI models error",
            auth_error,
            default_diagnostic_key=ExtensionDiagnosticKey.AI_MODELS
        )
        keyed_diagnostic = api_context.extension_api.extension_add_diagnostics.call_args.kwargs["keyed_diagnostic"][0]
        self.assertEqual(keyed_diagnostic.key, ExtensionDiagnosticKey.AI_MODELS)
        self.assertEqual(keyed_diagnostic.concern, DiagnosticConcern.AUTHENTICATION)
        self.assertEqual(keyed_diagnostic.title, AUTHENTICATION_ERROR_TITLE)
        self.assertEqual(keyed_diagnostic.explanation, INVALID_API_KEY_MESSAGE)
        self.assertEqual(keyed_diagnostic.action, diagnostic_action)

        api_context.extension_api.reset_mock()
        await error_handler.report_callback_error("Setup failure", auth_error)
        report_diagnostic = api_context.extension_api.extension_set_report.call_args.kwargs["report"].diagnostics[0]
        self.assertEqual(report_diagnostic.concern, DiagnosticConcern.AUTHENTICATION)
        self.assertEqual(report_diagnostic.title, AUTHENTICATION_ERROR_TITLE)

        api_context.extension_api.reset_mock()
        unexpected_failure_title = "Unexpected failure"
        crash_message = "Crash"
        await error_handler.report_callback_error(unexpected_failure_title, RuntimeError(crash_message))
        default_diagnostic = api_context.extension_api.extension_set_report.call_args.kwargs["report"].diagnostics[0]
        self.assertEqual(default_diagnostic.severity, DiagnosticSeverity.ERROR)
        self.assertEqual(default_diagnostic.concern, DiagnosticConcern.RUNTIME)
        self.assertEqual(default_diagnostic.title, unexpected_failure_title)
        self.assertEqual(default_diagnostic.explanation, crash_message)


if __name__ == "__main__":
    unittest.main()
