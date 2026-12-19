from __future__ import annotations

import asyncio
import unittest
from typing import Any, Dict, Optional
from unittest.mock import MagicMock

from picteus_extension_sdk.errors import CallbackNotImplementedError, GenerationError
from picteus_ws_client import (
    AssetKind,
    GenerationErrorCode,
    GenerationJobError,
    GenerationJobProgress,
    GenerationJobReportKind,
    GenerationJobUsage
)
from tests.test_helpers import (
    ESTIMATED_COST_USD,
    GENERATED_IMAGE_IDENTIFIER,
    JOB_IDENTIFIER,
    POLL_INTERVAL_MILLISECONDS,
    PROVIDER_JOB_IDENTIFIER,
    QUOTA_EXCEEDED_MESSAGE,
    REMOTE_PROVIDER_JOB_IDENTIFIER,
    RENDERING_PROGRESS_MESSAGE,
    SAFETY_BLOCKED_MESSAGE,
    SAMPLE_PROGRESS_MESSAGE,
    SAMPLE_PROGRESS_PERCENTAGE,
    SECOND_ESTIMATED_COST_USD,
    SECOND_PROGRESS_PERCENTAGE,
    UNEXPECTED_CRASH_MESSAGE,
    create_mock_communicator,
    create_sample_generation_request,
    create_test_image_generation_handler
)


class ImageGenerationHandlerTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_execute_mode_reports_progress_and_completion(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        request = create_sample_generation_request()

        async def on_generate(_communicator: Any, _request: Any, context: Any) -> Dict[str, Any]:
            await context.report_progress(percentage=SAMPLE_PROGRESS_PERCENTAGE, message=SAMPLE_PROGRESS_MESSAGE)
            return {
                "outputImageIds": [GENERATED_IMAGE_IDENTIFIER],
                "usage": {"cost": ESTIMATED_COST_USD}
            }

        handler = create_test_image_generation_handler(generation_api, on_generate_image=on_generate)
        await handler.handle_generate(communicator_state.communicator, {"mode": "execute", "request": request})

        self.assertEqual(generation_api.generation_report.call_count, 2)
        progress_report = generation_api.generation_report.call_args_list[0].kwargs["generation_report_request"].actual_instance
        self.assertEqual(progress_report.kind, GenerationJobReportKind.PROGRESS)
        self.assertEqual(progress_report.progress.percentage, SAMPLE_PROGRESS_PERCENTAGE)
        self.assertEqual(progress_report.progress.message, SAMPLE_PROGRESS_MESSAGE)

        completed_report = generation_api.generation_report.call_args_list[1].kwargs["generation_report_request"].actual_instance
        self.assertEqual(completed_report.kind, GenerationJobReportKind.COMPLETED)
        self.assertEqual(len(completed_report.output_assets), 1)
        self.assertEqual(completed_report.output_assets[0].kind, AssetKind.IMAGE)
        self.assertEqual(completed_report.output_assets[0].id, GENERATED_IMAGE_IDENTIFIER)
        self.assertEqual(completed_report.usage.cost, ESTIMATED_COST_USD)

    async def test_execute_mode_maps_generation_error_and_unexpected_error(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        request = create_sample_generation_request()

        async def fail_quota(_communicator: Any, _request: Any, _context: Any) -> Dict[str, Any]:
            raise GenerationError(GenerationErrorCode.QUOTA, QUOTA_EXCEEDED_MESSAGE)

        quota_handler = create_test_image_generation_handler(generation_api, on_generate_image=fail_quota)
        await quota_handler.handle_generate(communicator_state.communicator, {"mode": "execute", "request": request})

        failed_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(failed_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(failed_report.error.code, GenerationErrorCode.QUOTA)
        self.assertEqual(failed_report.error.message, QUOTA_EXCEEDED_MESSAGE)

        generation_api.reset_mock()

        async def fail_unexpected(_communicator: Any, _request: Any, _context: Any) -> Dict[str, Any]:
            raise RuntimeError(UNEXPECTED_CRASH_MESSAGE)

        internal_handler = create_test_image_generation_handler(generation_api, on_generate_image=fail_unexpected)
        await internal_handler.handle_generate(communicator_state.communicator, {"mode": "execute", "request": request})

        internal_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(internal_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(internal_report.error.code, GenerationErrorCode.INTERNAL)
        self.assertEqual(internal_report.error.message, UNEXPECTED_CRASH_MESSAGE)

    async def test_execute_mode_cancellation_sets_event_and_suppresses_default_not_implemented(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        request = create_sample_generation_request()
        started_event = asyncio.Event()

        abort_message = "Aborted by user"

        async def on_generate(_communicator: Any, _request: Any, context: Any) -> Dict[str, Any]:
            started_event.set()
            await context.cancel_event.wait()
            raise RuntimeError(abort_message)

        handler = create_test_image_generation_handler(generation_api, on_generate_image=on_generate)
        generate_task = asyncio.create_task(
            handler.handle_generate(communicator_state.communicator, {"mode": "execute", "request": request})
        )
        await started_event.wait()
        await handler.handle_cancel(communicator_state.communicator, {"jobId": JOB_IDENTIFIER})
        await generate_task

        cancelled_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(cancelled_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(cancelled_report.error.code, GenerationErrorCode.CANCELLED)
        self.assertEqual(cancelled_report.error.message, abort_message)

    async def test_submit_mode_async_immediate_and_error(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        request = create_sample_generation_request()

        submitted_provider_state = {"phase": "queued"}
        queued_message = "Queued"

        async def submit_async(_communicator: Any, _request: Any) -> Dict[str, Any]:
            return {
                "status": "submitted",
                "providerJobId": PROVIDER_JOB_IDENTIFIER,
                "providerState": submitted_provider_state,
                "pollIntervalMilliseconds": POLL_INTERVAL_MILLISECONDS,
                "progress": GenerationJobProgress(percentage=0, message=queued_message)
            }

        async_handler = create_test_image_generation_handler(generation_api, on_submit_image_generation=submit_async)
        await async_handler.handle_generate(communicator_state.communicator, {"mode": "submit", "request": request})

        generation_api.generation_submit.assert_called_once()
        submit_body = generation_api.generation_submit.call_args.kwargs["generation_job_submit"]
        self.assertEqual(submit_body.provider_job_id, PROVIDER_JOB_IDENTIFIER)
        self.assertEqual(submit_body.provider_state, submitted_provider_state)
        self.assertEqual(submit_body.poll_interval_milliseconds, POLL_INTERVAL_MILLISECONDS)
        self.assertEqual(submit_body.progress.message, queued_message)

        async def submit_immediate(_communicator: Any, _request: Any) -> Dict[str, Any]:
            return {
                "status": "completed",
                "outputImageIds": [GENERATED_IMAGE_IDENTIFIER],
                "usage": GenerationJobUsage(cost=ESTIMATED_COST_USD)
            }

        immediate_handler = create_test_image_generation_handler(generation_api, on_submit_image_generation=submit_immediate)
        await immediate_handler.handle_generate(communicator_state.communicator, {"mode": "submit", "request": request})
        completed_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(completed_report.kind, GenerationJobReportKind.COMPLETED)

        generation_api.reset_mock()
        submit_error_message = "Provider unreachable"

        async def submit_failure(_communicator: Any, _request: Any) -> Dict[str, Any]:
            raise RuntimeError(submit_error_message)

        failing_handler = create_test_image_generation_handler(generation_api, on_submit_image_generation=submit_failure)
        await failing_handler.handle_generate(communicator_state.communicator, {"mode": "submit", "request": request})
        failed_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(failed_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(failed_report.error.code, GenerationErrorCode.INTERNAL)
        self.assertEqual(failed_report.error.message, submit_error_message)

    async def test_poll_mode_pending_completed_failed_and_error(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        request = create_sample_generation_request()
        poll_payload: Dict[str, Any] = {
            "request": request,
            "providerJobId": PROVIDER_JOB_IDENTIFIER,
            "providerState": {"step": 1}
        }

        next_provider_state = {"step": 2}

        async def poll_pending(_communicator: Any, _request: Any, _provider_job_id: str, _state: Optional[Dict[str, Any]]) -> Dict[str, Any]:
            return {
                "status": "pending",
                "progress": {"percentage": SECOND_PROGRESS_PERCENTAGE, "message": RENDERING_PROGRESS_MESSAGE},
                "providerState": next_provider_state,
                "pollIntervalMilliseconds": POLL_INTERVAL_MILLISECONDS
            }

        pending_handler = create_test_image_generation_handler(generation_api, on_poll_image_generation=poll_pending)
        await pending_handler.handle_poll(communicator_state.communicator, poll_payload)  # type: ignore[arg-type]
        progress_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(progress_report.kind, GenerationJobReportKind.PROGRESS)
        self.assertEqual(progress_report.progress.percentage, SECOND_PROGRESS_PERCENTAGE)
        self.assertEqual(progress_report.provider_state, next_provider_state)

        generation_api.reset_mock()

        async def poll_completed(_communicator: Any, _request: Any, _provider_job_id: str, _state: Optional[Dict[str, Any]]) -> Dict[str, Any]:
            return {
                "status": "completed",
                "outputImageIds": [GENERATED_IMAGE_IDENTIFIER],
                "usage": {"cost": SECOND_ESTIMATED_COST_USD}
            }

        completed_handler = create_test_image_generation_handler(generation_api, on_poll_image_generation=poll_completed)
        await completed_handler.handle_poll(communicator_state.communicator, poll_payload)  # type: ignore[arg-type]
        completed_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(completed_report.kind, GenerationJobReportKind.COMPLETED)
        self.assertEqual(completed_report.usage.cost, SECOND_ESTIMATED_COST_USD)

        generation_api.reset_mock()

        async def poll_failed(_communicator: Any, _request: Any, _provider_job_id: str, _state: Optional[Dict[str, Any]]) -> Dict[str, Any]:
            return {
                "status": "failed",
                "error": GenerationJobError(code=GenerationErrorCode.SAFETYFILTER, message=SAFETY_BLOCKED_MESSAGE)
            }

        failed_handler = create_test_image_generation_handler(generation_api, on_poll_image_generation=poll_failed)
        await failed_handler.handle_poll(communicator_state.communicator, poll_payload)  # type: ignore[arg-type]
        failed_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(failed_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(failed_report.error.code, GenerationErrorCode.SAFETYFILTER)

        generation_api.reset_mock()

        async def poll_raises(_communicator: Any, _request: Any, _provider_job_id: str, _state: Optional[Dict[str, Any]]) -> Dict[str, Any]:
            raise GenerationError(GenerationErrorCode.TIMEOUT, "Poll timed out")

        throwing_handler = create_test_image_generation_handler(generation_api, on_poll_image_generation=poll_raises)
        await throwing_handler.handle_poll(communicator_state.communicator, poll_payload)  # type: ignore[arg-type]
        timeout_report = generation_api.generation_report.call_args.kwargs["generation_report_request"].actual_instance
        self.assertEqual(timeout_report.kind, GenerationJobReportKind.FAILED)
        self.assertEqual(timeout_report.error.code, GenerationErrorCode.TIMEOUT)

    async def test_cancel_mode_forwards_remote_cancel_and_rethrows_not_implemented(self) -> None:
        generation_api = MagicMock()
        communicator_state = create_mock_communicator()
        captured_cancel: Dict[str, Any] = {}

        async def on_cancel(
                _communicator: Any,
                job_id: str,
                provider_job_id: Optional[str],
                provider_state: Optional[Dict[str, Any]]
        ) -> None:
            captured_cancel["jobId"] = job_id
            captured_cancel["providerJobId"] = provider_job_id
            captured_cancel["providerState"] = provider_state

        cancel_provider_state = {"cancelUrl": "https://provider.example/cancel"}
        custom_handler = create_test_image_generation_handler(generation_api, on_cancel_image_generation=on_cancel)
        await custom_handler.handle_cancel(
            communicator_state.communicator,
            {
                "jobId": JOB_IDENTIFIER,
                "providerJobId": REMOTE_PROVIDER_JOB_IDENTIFIER,
                "providerState": cancel_provider_state
            }
        )
        self.assertEqual(
            captured_cancel,
            {
                "jobId": JOB_IDENTIFIER,
                "providerJobId": REMOTE_PROVIDER_JOB_IDENTIFIER,
                "providerState": cancel_provider_state
            }
        )

        default_handler = create_test_image_generation_handler(generation_api)
        with self.assertRaises(CallbackNotImplementedError):
            await default_handler.handle_cancel(
                communicator_state.communicator,
                {"jobId": JOB_IDENTIFIER, "providerJobId": REMOTE_PROVIDER_JOB_IDENTIFIER}
            )


if __name__ == "__main__":
    unittest.main()
