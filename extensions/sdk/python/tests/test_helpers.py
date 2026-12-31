from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar
from unittest.mock import MagicMock

from picteus_extension_sdk.api_helper import ApiHelper
from picteus_extension_sdk.extension_error_handler import ExtensionErrorHandler
from picteus_extension_sdk.generated.generation_parameter_roles import GenerationParameterRole
from picteus_extension_sdk.generated.sdk_models import ImageGenerationRequest
from picteus_extension_sdk.image_generation_handler import ImageGenerationHandler, ImageGenerationHooks
from picteus_extension_sdk.picteus_extension import Communicator, PicteusExtension
from picteus_ws_client import (
    AiModel,
    AiModelModality,
    ApplicationMetadata,
    AssetKind,
    ExtensionAiModel,
    GenerationInputSlotRole,
    Image,
    ImageMetadata,
    Repository
)

ResultType = TypeVar("ResultType")

EXTENSION_IDENTIFIER = "test-extension"
EXTENSION_DISPLAY_NAME = "Test Extension"
EXTENSION_DESCRIPTION = "extension 'test-extension' ('Test Extension')"
IMAGE_IDENTIFIER = "image-1"
SECOND_IMAGE_IDENTIFIER = "image-2"
MASK_IMAGE_IDENTIFIER = "mask-1"
GENERATED_IMAGE_IDENTIFIER = "11111111-1111-4111-8111-111111111111"
REPOSITORY_IDENTIFIER = "repository-1"
EXTENSION_REPOSITORY_IDENTIFIER = "extension-repository-1"
FALLBACK_REPOSITORY_IDENTIFIER = "fallback-repository-1"
TARGET_REPOSITORY_IDENTIFIER = "target-repository-1"
JOB_IDENTIFIER = "job-123"
PROVIDER_JOB_IDENTIFIER = "provider-job-42"
REMOTE_PROVIDER_JOB_IDENTIFIER = "remote-job-7"
MODEL_TECHNICAL_IDENTIFIER = "model-1"
MODEL_NAME = "Model 1"
SECOND_MODEL_TECHNICAL_IDENTIFIER = "model-2"
MODEL_TAGS = ["TestProvider", "model-1"]
SAMPLE_PROMPT = "A sunset over the ocean"
SAMPLE_IMAGE_BYTES = b"\x01\x02\x03\x04"
SAMPLE_INCEPTION_DATE = 1_700_000_000_000
DEFAULT_EDGE_SIZE = 1_024
CUSTOM_WIDTH = 512
CUSTOM_HEIGHT = 256
SAMPLE_STEP_COUNT = 20
SAMPLE_SEED = 42
SAMPLE_PROGRESS_PERCENTAGE = 50
SECOND_PROGRESS_PERCENTAGE = 75
POLL_INTERVAL_MILLISECONDS = 2_000
ESTIMATED_COST_USD = 0.05
SECOND_ESTIMATED_COST_USD = 0.02
SAMPLE_POLL_INTERVAL_MILLISECONDS = 5
SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS = 10
SAMPLE_POLL_TIMEOUT_MILLISECONDS = 25
SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS = 500
SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS = 2_000
SAMPLE_RELATIVE_DIRECTORY = "2026/summer"
SAMPLE_IMAGE_BASENAME = "sunset"
SAMPLE_IMAGE_FILENAME = f"{SAMPLE_IMAGE_BASENAME}.png"
SAMPLE_PROGRESS_MESSAGE = "Halfway"
RENDERING_PROGRESS_MESSAGE = "Rendering"
QUOTA_EXCEEDED_MESSAGE = "Quota exceeded"
UNEXPECTED_CRASH_MESSAGE = "Unexpected crash"
SAFETY_BLOCKED_MESSAGE = "Blocked by safety filter"
INVALID_API_KEY_MESSAGE = "Invalid API key"
AUTHENTICATION_ERROR_TITLE = "Authentication error"


async def run_inline(function: Callable[[], ResultType]) -> ResultType:
    return function()


def create_sample_image(**overrides: Any) -> Any:
    data: Dict[str, Any] = {
        "id": IMAGE_IDENTIFIER,
        "repository_id": REPOSITORY_IDENTIFIER,
        "name": SAMPLE_IMAGE_FILENAME,
        "url": f"file:///photos/{SAMPLE_RELATIVE_DIRECTORY}/{SAMPLE_IMAGE_FILENAME}"
    }
    data.update(overrides)
    return SimpleNamespace(**data)


def create_sample_repository(**overrides: Any) -> Any:
    data: Dict[str, Any] = {
        "id": REPOSITORY_IDENTIFIER,
        "name": "Photos",
        "url": "file:///photos"
    }
    data.update(overrides)
    return SimpleNamespace(**data)


def create_sample_ai_model(**overrides: Any) -> AiModel:
    data: Dict[str, Any] = {
        "technicalId": MODEL_TECHNICAL_IDENTIFIER,
        "name": MODEL_NAME,
        "modalities": [AiModelModality.IMAGE_DOT_GENERATION]
    }
    data.update(overrides)
    return AiModel(**data)


def create_sample_generation_request(**overrides: Any) -> ImageGenerationRequest:
    request: Dict[str, Any] = {
        "jobId": JOB_IDENTIFIER,
        "modelTechnicalId": MODEL_TECHNICAL_IDENTIFIER,
        "aiModel": {
            "technicalId": MODEL_TECHNICAL_IDENTIFIER,
            "name": MODEL_NAME,
            "modalities": [AiModelModality.IMAGE_DOT_GENERATION.value],
            "specifications": {
                "imageGeneration": {
                    "inputSlots": [
                        {"id": "source", "role": GenerationInputSlotRole.SOURCE.value, "minCount": 0, "maxCount": 1},
                        {"id": "reference", "role": GenerationInputSlotRole.REFERENCE.value, "minCount": 0, "maxCount": 3},
                        {"id": "mask", "role": GenerationInputSlotRole.MASK.value, "minCount": 0, "maxCount": 1}
                    ],
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "prompt": {"type": "string", "title": "Prompt", "semantics": {"role": GenerationParameterRole.PROMPT.value}},
                            "steps": {"type": "integer", "title": "Steps"}
                        }
                    }
                }
            }
        },
        "inputSlots": [
            {"slotId": "source", "assets": [{"kind": AssetKind.IMAGE.value, "id": IMAGE_IDENTIFIER}]},
            {"slotId": "reference", "assets": [{"kind": AssetKind.IMAGE.value, "id": SECOND_IMAGE_IDENTIFIER}]},
            {"slotId": "mask", "assets": [{"kind": AssetKind.IMAGE.value, "id": MASK_IMAGE_IDENTIFIER}]}
        ],
        "parameters": {"prompt": SAMPLE_PROMPT, "steps": SAMPLE_STEP_COUNT}
    }
    request.update(overrides)
    return request  # type: ignore[return-value]


@dataclass
class MockApiHelperContext:
    helper: ApiHelper
    image_api: MagicMock
    repository_api: MagicMock
    extension_api: MagicMock


def create_mock_api_helper_context() -> MockApiHelperContext:
    sample_image = create_sample_image()
    stored_image = create_sample_image(id=GENERATED_IMAGE_IDENTIFIER)
    sample_repository = create_sample_repository()
    extension_repository = create_sample_repository(
        id=EXTENSION_REPOSITORY_IDENTIFIER,
        name=EXTENSION_DISPLAY_NAME,
        url="file:///extensions/test"
    )

    image_api = MagicMock()
    image_api.image_get.return_value = sample_image
    image_api.image_download.return_value = bytearray(SAMPLE_IMAGE_BYTES)
    image_api.image_get_tags.return_value = ["existing-tag"]
    image_api.image_get_features.return_value = []
    image_api.image_get_metadata.return_value = ImageMetadata(
        all=f'{{"software": "Picteus", "seed": {SAMPLE_SEED}}}'
    )
    image_api.image_get_application_metadata.return_value = ApplicationMetadata(items=[])

    repository_api = MagicMock()
    repository_api.repository_get.return_value = sample_repository
    repository_api.repository_ensure.return_value = extension_repository
    repository_api.repository_store_image.return_value = stored_image

    extension_api = MagicMock()
    extension_api.extension_set_ai_models.side_effect = lambda id, ai_model: [
        ExtensionAiModel(
            creationDate=SAMPLE_INCEPTION_DATE,
            modificationDate=SAMPLE_INCEPTION_DATE,
            technicalId=model.technical_id,
            name=model.name,
            modalities=model.modalities,
            extensionId=EXTENSION_IDENTIFIER
        )
        for model in ai_model
    ]

    helper = ApiHelper(
        EXTENSION_IDENTIFIER,
        lambda: EXTENSION_DISPLAY_NAME,
        image_api,
        repository_api,
        extension_api,
        run_inline
    )
    return MockApiHelperContext(
        helper=helper,
        image_api=image_api,
        repository_api=repository_api,
        extension_api=extension_api
    )


@dataclass
class MockCommunicatorState:
    communicator: Communicator
    logs: List[Tuple[str, str]] = field(default_factory=list)


def create_mock_communicator() -> MockCommunicatorState:
    logs: List[Tuple[str, str]] = []
    communicator = MagicMock(spec=Communicator)
    communicator.send_log.side_effect = lambda message, level="info": logs.append((message, level))
    return MockCommunicatorState(communicator=communicator, logs=logs)


def create_test_image_generation_handler(
        generation_api: MagicMock,
        *,
        on_generate_image: Any = None,
        on_submit_image_generation: Any = None,
        on_poll_image_generation: Any = None,
        on_cancel_image_generation: Any = None
) -> ImageGenerationHandler:
    base_extension = PicteusExtension.__new__(PicteusExtension)
    base_extension._extension_id = EXTENSION_IDENTIFIER  # type: ignore[attr-defined]
    base_extension.extension = MagicMock(id=EXTENSION_IDENTIFIER, name=EXTENSION_DISPLAY_NAME)
    hooks = ImageGenerationHooks(
        on_generate_image=on_generate_image or base_extension.on_generate_image,
        on_submit_image_generation=on_submit_image_generation or base_extension.on_submit_image_generation,
        on_poll_image_generation=on_poll_image_generation or base_extension.on_poll_image_generation,
        on_cancel_image_generation=on_cancel_image_generation or base_extension.on_cancel_image_generation
    )
    return ImageGenerationHandler(generation_api, run_inline, hooks)


def create_test_error_handler(api_context: MockApiHelperContext) -> Tuple[ExtensionErrorHandler, MagicMock]:
    logger = MagicMock(spec=logging.Logger)
    handler = ExtensionErrorHandler(api_context.helper.extension, logger, lambda: EXTENSION_DESCRIPTION)
    return handler, logger
