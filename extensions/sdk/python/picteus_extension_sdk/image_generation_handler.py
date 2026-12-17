from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, List, Optional, TYPE_CHECKING, Type, TypeVar

import picteus_ws_client
from picteus_extension_sdk.api_helper.images_api_helper import ExecutorRunner
from picteus_extension_sdk.errors import CallbackNotImplementedError, GenerationError
from picteus_extension_sdk.generated.sdk_models import (
    GenerationProviderState,
    ImageGenerateCancelPayload,
    ImageGeneratePayload,
    ImageGeneratePollPayload,
    ImageGenerationPollResult,
    ImageGenerationRequest,
    ImageGenerationResult,
    ImageGenerationSubmitResult
)
from picteus_ws_client import (
    AssetKind,
    GenerationAssetReference,
    GenerationErrorCode,
    GenerationJobCompletedReport,
    GenerationJobError,
    GenerationJobFailedReport,
    GenerationJobProgress,
    GenerationJobProgressReport,
    GenerationJobReportKind,
    GenerationJobSubmit,
    GenerationJobUsage,
    GenerationReportRequest
)

if TYPE_CHECKING:
    from picteus_extension_sdk.picteus_extension import Communicator

TModel = TypeVar("TModel")


class ImageGenerationContext:
    """Per-job cancellation and progress reporting context passed to on_generate_image."""

    def __init__(
            self,
            cancel_event: asyncio.Event,
            report_progress_callback: Callable[[GenerationJobProgress], Awaitable[None]]
    ) -> None:
        self.cancel_event: asyncio.Event = cancel_event
        self._report_progress_callback: Callable[[GenerationJobProgress], Awaitable[None]] = report_progress_callback

    async def report_progress(self, percentage: Optional[int] = None, message: Optional[str] = None) -> None:
        progress = GenerationJobProgress(percentage=percentage, message=message)
        await self._report_progress_callback(progress)


@dataclass(frozen=True)
class ImageGenerationHooks:
    """Extension hook callbacks invoked by ImageGenerationHandler."""

    on_generate_image: Callable[
        [Communicator, ImageGenerationRequest, ImageGenerationContext],
        Awaitable[ImageGenerationResult]
    ]
    on_submit_image_generation: Callable[
        [Communicator, ImageGenerationRequest],
        Awaitable[ImageGenerationSubmitResult]
    ]
    on_poll_image_generation: Callable[
        [Communicator, ImageGenerationRequest, str, Optional[GenerationProviderState]],
        Awaitable[ImageGenerationPollResult]
    ]
    on_cancel_image_generation: Callable[
        [Communicator, str, Optional[str], Optional[GenerationProviderState]],
        Awaitable[None]
    ]


class ImageGenerationHandler:
    """Handles image.generate, image.generate.poll, and image.generate.cancel lifecycle callbacks."""

    def __init__(
            self,
            generation_api: picteus_ws_client.GenerationApi,
            run_in_executor: ExecutorRunner,
            hooks: ImageGenerationHooks
    ) -> None:
        self._generation_api: picteus_ws_client.GenerationApi = generation_api
        self._run_in_executor: ExecutorRunner = run_in_executor
        self._hooks: ImageGenerationHooks = hooks
        self._active_generation_cancel_events: Dict[str, asyncio.Event] = {}

    async def handle_generate(
            self,
            communicator: Communicator,
            generate_payload: ImageGeneratePayload
    ) -> None:
        mode: str = generate_payload["mode"]
        request: ImageGenerationRequest = generate_payload["request"]
        job_id: str = request["jobId"]

        if mode == "execute":
            cancel_event = asyncio.Event()
            self._active_generation_cancel_events[job_id] = cancel_event
            context = ImageGenerationContext(
                cancel_event,
                lambda progress: self._report_progress(job_id, progress=progress)
            )
            try:
                result = await self._hooks.on_generate_image(communicator, request, context)
                await self._report_completed(job_id, result["outputImageIds"], result.get("usage"))
            except Exception as exception:
                await self._report_failure(
                    job_id,
                    self._to_generation_job_error(exception, cancel_event.is_set())
                )
            finally:
                self._active_generation_cancel_events.pop(job_id, None)
        elif mode == "submit":
            try:
                submit_result = await self._hooks.on_submit_image_generation(communicator, request)
                status: str = submit_result["status"]
                if status == "completed":
                    await self._report_completed(job_id, submit_result["outputImageIds"], submit_result.get("usage"))
                else:
                    submit_body = GenerationJobSubmit(
                        providerJobId=submit_result["providerJobId"],
                        providerState=submit_result.get("providerState"),
                        pollIntervalMilliseconds=submit_result.get("pollIntervalMilliseconds"),
                        progress=self._coerce_model(submit_result.get("progress"), GenerationJobProgress)
                    )
                    await self._run_in_executor(
                        lambda: self._generation_api.generation_submit(
                            id=job_id,
                            generation_job_submit=submit_body
                        )
                    )
            except Exception as exception:
                await self._report_failure(
                    job_id,
                    self._to_generation_job_error(exception, False)
                )

    async def handle_poll(
            self,
            communicator: Communicator,
            poll_payload: ImageGeneratePollPayload
    ) -> None:
        request: ImageGenerationRequest = poll_payload["request"]
        job_id: str = request["jobId"]
        provider_job_id: str = poll_payload["providerJobId"]
        provider_state: Optional[GenerationProviderState] = poll_payload.get("providerState")
        try:
            poll_result = await self._hooks.on_poll_image_generation(
                communicator,
                request,
                provider_job_id,
                provider_state
            )
            status: str = poll_result["status"]
            if status == "pending":
                await self._report_progress(
                    job_id,
                    progress=self._coerce_model(poll_result.get("progress"), GenerationJobProgress),
                    provider_state=poll_result.get("providerState"),
                    poll_interval_milliseconds=poll_result.get("pollIntervalMilliseconds")
                )
            elif status == "completed":
                await self._report_completed(job_id, poll_result["outputImageIds"], poll_result.get("usage"))
            else:
                await self._report_failure(job_id, self._coerce_error(poll_result["error"]))
        except Exception as exception:
            await self._report_failure(
                job_id,
                self._to_generation_job_error(exception, False)
            )

    async def handle_cancel(
            self,
            communicator: Communicator,
            cancel_payload: ImageGenerateCancelPayload
    ) -> None:
        job_id: str = cancel_payload["jobId"]
        provider_job_id: Optional[str] = cancel_payload.get("providerJobId")
        active_event = self._active_generation_cancel_events.get(job_id)
        if active_event is not None:
            active_event.set()
        try:
            await self._hooks.on_cancel_image_generation(
                communicator,
                job_id,
                provider_job_id,
                cancel_payload.get("providerState")
            )
        except CallbackNotImplementedError:
            # Synchronous models rely on context.cancel_event for cancellation and do not need to override on_cancel_image_generation()
            if provider_job_id is None:
                return
            raise

    async def _send_report(self, job_id: str, report: GenerationReportRequest) -> None:
        await self._run_in_executor(
            lambda: self._generation_api.generation_report(
                id=job_id,
                generation_report_request=report
            )
        )

    async def _report_progress(
            self,
            job_id: str,
            *,
            progress: Optional[GenerationJobProgress] = None,
            provider_state: Optional[GenerationProviderState] = None,
            poll_interval_milliseconds: Optional[int] = None
    ) -> None:
        await self._send_report(
            job_id,
            GenerationReportRequest(
                GenerationJobProgressReport(
                    kind=GenerationJobReportKind.PROGRESS,
                    progress=progress,
                    providerState=provider_state,
                    pollIntervalMilliseconds=poll_interval_milliseconds
                )
            )
        )

    async def _report_completed(
            self,
            job_id: str,
            output_image_ids: List[str],
            usage: Optional[Any] = None
    ) -> None:
        await self._send_report(
            job_id,
            GenerationReportRequest(
                GenerationJobCompletedReport(
                    kind=GenerationJobReportKind.COMPLETED,
                    outputAssets=[
                        GenerationAssetReference(kind=AssetKind.IMAGE, id=image_id)
                        for image_id in output_image_ids
                    ],
                    usage=self._coerce_model(usage, GenerationJobUsage)
                )
            )
        )

    async def _report_failure(self, job_id: str, error: GenerationJobError) -> None:
        await self._send_report(
            job_id,
            GenerationReportRequest(
                GenerationJobFailedReport(
                    kind=GenerationJobReportKind.FAILED,
                    error=error
                )
            )
        )

    @staticmethod
    def _to_generation_job_error(exception: Exception, is_cancelled: bool) -> GenerationJobError:
        if isinstance(exception, GenerationError):
            return GenerationJobError(code=exception.code, message=str(exception))
        if is_cancelled or isinstance(exception, asyncio.CancelledError):
            message: str = str(exception) if len(str(exception)) > 0 else "The image generation job was cancelled"
            return GenerationJobError(code=GenerationErrorCode.CANCELLED, message=message)
        return GenerationJobError(code=GenerationErrorCode.INTERNAL, message=str(exception))

    @staticmethod
    def _coerce_model(value: Any, model_class: Type[TModel]) -> Optional[TModel]:
        if value is None or isinstance(value, model_class):
            return value
        if isinstance(value, dict):
            return model_class.from_dict(value)  # type: ignore[attr-defined]
        return value

    @staticmethod
    def _coerce_error(error: Any) -> GenerationJobError:
        coerced: Optional[GenerationJobError] = ImageGenerationHandler._coerce_model(error, GenerationJobError)
        if isinstance(coerced, GenerationJobError):
            return coerced
        return GenerationJobError(code=GenerationErrorCode.INTERNAL, message=str(error))
