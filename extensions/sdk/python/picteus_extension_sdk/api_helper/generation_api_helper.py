from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, Generic, List, Optional, Sequence, Set, TypeVar

from picteus_extension_sdk.api_helper.images_api_helper import ImagesApiHelper
from picteus_extension_sdk.api_helper.repositories_api_helper import RepositoriesApiHelper
from picteus_extension_sdk.errors import GenerationError
from picteus_extension_sdk.generated.sdk_models import ImageGenerationRequest
from picteus_ws_client import (
    AssetKind,
    GenerationErrorCode,
    GenerationInputSlotRole,
    GenerationRecipe,
    GenerationRecipePrompt,
    GenerationRecipeVersion,
    ImageFormat,
    ImageResizeRender,
    InstructionsPrompt,
    PromptKind,
    Software,
    TextualPrompt
)

T = TypeVar("T")


@dataclass
class DownloadedSlotImage:
    """Image bytes downloaded for a single input slot asset."""

    image_id: str
    bytes_data: bytes


@dataclass
class PollCheckResult(Generic[T]):
    """Outcome returned by each check callback in GenerationApiHelper.poll_until."""

    is_done: bool
    value: Optional[T] = None


class GenerationApiHelper:
    """High-level async helper composing ImagesApiHelper and RepositoriesApiHelper for generation jobs."""

    _DEFAULT_POLL_INTERVAL_MILLISECONDS: int = 1_000
    _DEFAULT_MAXIMUM_POLL_INTERVAL_MILLISECONDS: int = 5_000
    _DEFAULT_POLL_TIMEOUT_MILLISECONDS: int = 300_000
    _POLL_BACKOFF_FACTOR: float = 1.5
    _POLLING_CANCELLED_MESSAGE: str = "Polling was cancelled"

    def __init__(
            self,
            images_helper: ImagesApiHelper,
            repositories_helper: RepositoriesApiHelper
    ) -> None:
        self._images_helper: ImagesApiHelper = images_helper
        self._repositories_helper: RepositoriesApiHelper = repositories_helper

    @staticmethod
    async def poll_until(
            check: Callable[[], Awaitable[PollCheckResult[T]]],
            *,
            interval_milliseconds: int = _DEFAULT_POLL_INTERVAL_MILLISECONDS,
            maximum_interval_milliseconds: int = _DEFAULT_MAXIMUM_POLL_INTERVAL_MILLISECONDS,
            timeout_milliseconds: int = _DEFAULT_POLL_TIMEOUT_MILLISECONDS,
            cancel_event: Optional[asyncio.Event] = None
    ) -> T:
        initial_interval_milliseconds: int = max(1, interval_milliseconds)
        effective_maximum_interval_milliseconds: int = max(initial_interval_milliseconds, maximum_interval_milliseconds)
        effective_timeout_milliseconds: int = max(1, timeout_milliseconds)
        deadline: float = time.monotonic() + (effective_timeout_milliseconds / 1000.0)
        current_interval_milliseconds: int = initial_interval_milliseconds

        while True:
            if cancel_event is not None and cancel_event.is_set():
                raise GenerationError(GenerationErrorCode.CANCELLED, GenerationApiHelper._POLLING_CANCELLED_MESSAGE)

            check_result: PollCheckResult[T] = await check()
            if check_result.is_done:
                return check_result.value  # type: ignore[return-value]

            remaining_seconds: float = deadline - time.monotonic()
            if remaining_seconds <= 0:
                raise GenerationError(
                    GenerationErrorCode.TIMEOUT,
                    f"Polling timed out after {effective_timeout_milliseconds} ms"
                )

            sleep_seconds: float = min(current_interval_milliseconds / 1000.0, remaining_seconds)
            if cancel_event is not None:
                try:
                    await asyncio.wait_for(cancel_event.wait(), timeout=sleep_seconds)
                    raise GenerationError(GenerationErrorCode.CANCELLED, GenerationApiHelper._POLLING_CANCELLED_MESSAGE)
                except asyncio.TimeoutError:
                    pass
            else:
                await asyncio.sleep(sleep_seconds)

            current_interval_milliseconds = min(
                round(current_interval_milliseconds * GenerationApiHelper._POLL_BACKOFF_FACTOR),
                effective_maximum_interval_milliseconds
            )

    def get_slot_image_ids(
            self,
            request: ImageGenerationRequest,
            role: GenerationInputSlotRole
    ) -> List[str]:
        matching_slot_ids: Set[str] = self._get_slot_ids_for_role(request, role)
        if len(matching_slot_ids) == 0:
            return []

        image_ids: List[str] = []
        for slot in request.get("inputSlots", []):
            slot_id = self._read_field(slot, "slotId", "slot_id")
            if slot_id in matching_slot_ids:
                image_ids.extend(self._extract_image_ids(slot))
        return image_ids

    def get_primary_source_image_id(self, request: ImageGenerationRequest) -> Optional[str]:
        source_image_ids: List[str] = self.get_slot_image_ids(request, GenerationInputSlotRole.SOURCE)
        if len(source_image_ids) > 0:
            return source_image_ids[0]

        mask_slot_ids: Set[str] = self._get_slot_ids_for_role(request, GenerationInputSlotRole.MASK)

        for slot in request.get("inputSlots", []):
            slot_id = self._read_field(slot, "slotId", "slot_id")
            if slot_id in mask_slot_ids:
                continue
            slot_image_ids: List[str] = self._extract_image_ids(slot)
            if len(slot_image_ids) > 0:
                return slot_image_ids[0]
        return None

    async def resolve_target_repository_id(
            self,
            request: ImageGenerationRequest,
            *,
            should_prefer_source_repository: bool = False,
            fallback_repository_id: Optional[str] = None
    ) -> str:
        target_repository_id: Optional[str] = request.get("targetRepositoryId")
        if target_repository_id is not None:
            return target_repository_id

        if should_prefer_source_repository:
            primary_source_image_id: Optional[str] = self.get_primary_source_image_id(request)
            if primary_source_image_id is not None:
                source_location = await self._repositories_helper.resolve_source_image_location(primary_source_image_id)
                return source_location.repositoryId

        if fallback_repository_id is not None:
            return fallback_repository_id

        extension_repository = await self._repositories_helper.ensure_extension_repository()
        return extension_repository.id

    async def download_slot_images(
            self,
            request: ImageGenerationRequest,
            role: GenerationInputSlotRole,
            *,
            format: Optional[ImageFormat] = None,
            width: Optional[int] = None,
            height: Optional[int] = None,
            edge: Optional[int] = None,
            resize_render: Optional[ImageResizeRender] = None,
            strip_metadata: Optional[bool] = None
    ) -> List[DownloadedSlotImage]:
        image_ids: List[str] = self.get_slot_image_ids(request, role)
        downloaded_images: List[DownloadedSlotImage] = []
        for image_id in image_ids:
            bytes_data: bytes = await self._images_helper.download_bytes(
                image_id,
                format=format,
                width=width,
                height=height,
                edge=edge,
                resize_render=resize_render,
                strip_metadata=strip_metadata
            )
            downloaded_images.append(DownloadedSlotImage(image_id=image_id, bytes_data=bytes_data))
        return downloaded_images

    def build_recipe(
            self,
            request: ImageGenerationRequest,
            *,
            model_tags: Sequence[str],
            id: Optional[str] = None,
            url: Optional[str] = None,
            author: Optional[str] = None,
            inception_date: Optional[int] = None,
            aspect_ratio: Optional[float] = None,
            should_use_instructions_prompt: bool = False,
            extra_instructions: Optional[Dict[str, Any]] = None
    ) -> GenerationRecipe:
        input_asset_ids: List[str] = []
        seen_asset_ids: Set[str] = set()
        for slot in request.get("inputSlots", []):
            assets: Sequence[Any] = self._read_field(slot, "assets") or []
            for asset in assets:
                asset_id = self._read_field(asset, "id")
                if isinstance(asset_id, str) and asset_id not in seen_asset_ids:
                    seen_asset_ids.add(asset_id)
                    input_asset_ids.append(asset_id)

        request_prompt: Optional[str] = request.get("prompt")
        should_use_instructions: bool = (
                should_use_instructions_prompt
                or extra_instructions is not None
                or request_prompt is None
                or len(request_prompt) == 0
        )

        if should_use_instructions:
            instructions: Dict[str, Any] = {}
            if request_prompt is not None and len(request_prompt) > 0:
                instructions["prompt"] = request_prompt
            request_parameters = request.get("parameters")
            if isinstance(request_parameters, dict):
                instructions.update(request_parameters)
            if extra_instructions is not None:
                instructions.update(extra_instructions)
            prompt = GenerationRecipePrompt(
                InstructionsPrompt(kind=PromptKind.INSTRUCTIONS, value=instructions)
            )
        else:
            prompt = GenerationRecipePrompt(
                TextualPrompt(kind=PromptKind.TEXTUAL, text=request_prompt)
            )

        return GenerationRecipe(
            schemaVersion=int(GenerationRecipeVersion.NUMBER_2),
            software=Software.PICTEUS.value,
            modelTags=list(model_tags),
            id=id if id is not None else request.get("jobId"),
            url=url,
            author=author,
            inceptionDate=inception_date if inception_date is not None else int(time.time() * 1000),
            aspectRatio=aspect_ratio,
            inputAssets=input_asset_ids if len(input_asset_ids) > 0 else None,
            prompt=prompt
        )

    @staticmethod
    def _read_field(container: Any, camel_name: str, snake_name: Optional[str] = None) -> Any:
        if container is None:
            return None
        if isinstance(container, dict):
            if camel_name in container:
                return container[camel_name]
            if snake_name is not None and snake_name in container:
                return container[snake_name]
            return None
        if snake_name is not None and hasattr(container, snake_name):
            return getattr(container, snake_name)
        if hasattr(container, camel_name):
            return getattr(container, camel_name)
        return None

    @staticmethod
    def _enum_value(value: Any) -> Any:
        return value.value if hasattr(value, "value") else value

    @staticmethod
    def _get_slot_ids_for_role(request: ImageGenerationRequest, role: GenerationInputSlotRole) -> Set[str]:
        target_role: str = str(GenerationApiHelper._enum_value(role))
        declared_slots: Sequence[Any] = GenerationApiHelper._get_declared_input_slots(request)
        matching_slot_ids: Set[str] = set()
        for declared_slot in declared_slots:
            declared_role = GenerationApiHelper._enum_value(GenerationApiHelper._read_field(declared_slot, "role"))
            declared_id = GenerationApiHelper._read_field(declared_slot, "id")
            if declared_role == target_role and isinstance(declared_id, str):
                matching_slot_ids.add(declared_id)
        return matching_slot_ids

    @staticmethod
    def _get_declared_input_slots(request: ImageGenerationRequest) -> Sequence[Any]:
        ai_model = request.get("aiModel")
        specifications = GenerationApiHelper._read_field(ai_model, "specifications")
        image_generation = GenerationApiHelper._read_field(specifications, "imageGeneration", "image_generation")
        declared_slots = GenerationApiHelper._read_field(image_generation, "inputSlots", "input_slots")
        return declared_slots if declared_slots is not None else []

    @staticmethod
    def _extract_image_ids(slot: Any) -> List[str]:
        assets: Sequence[Any] = GenerationApiHelper._read_field(slot, "assets") or []
        image_ids: List[str] = []
        for asset in assets:
            kind = GenerationApiHelper._enum_value(GenerationApiHelper._read_field(asset, "kind"))
            asset_id = GenerationApiHelper._read_field(asset, "id")
            if kind == AssetKind.IMAGE.value and isinstance(asset_id, str):
                image_ids.append(asset_id)
        return image_ids


__all__ = [
    "DownloadedSlotImage",
    "GenerationApiHelper",
    "PollCheckResult"
]
