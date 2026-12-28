from __future__ import annotations

from typing import Callable

from picteus_extension_sdk.api_helper.extension_api_helper import ExtensionApiHelper
from picteus_extension_sdk.api_helper.generation_api_helper import (
    DownloadedSlotImage,
    GenerationApiHelper,
    PollCheckResult,
    RecipeUiExtraField
)
from picteus_extension_sdk.api_helper.images_api_helper import ExecutorRunner, ImagesApiHelper
from picteus_extension_sdk.api_helper.repositories_api_helper import RepositoriesApiHelper
from picteus_ws_client import ExtensionApi, ImageApi, RepositoryApi


class ApiHelper:
    """High-level extension-scoped facade composing domain API helpers."""

    def __init__(
            self,
            extension_id: str,
            default_repository_name_provider: Callable[[], str],
            image_api: ImageApi,
            repository_api: RepositoryApi,
            extension_api: ExtensionApi,
            run_in_executor: ExecutorRunner
    ) -> None:
        self.images: ImagesApiHelper = ImagesApiHelper(extension_id, image_api, run_in_executor)
        self.repositories: RepositoriesApiHelper = RepositoriesApiHelper(
            extension_id,
            default_repository_name_provider,
            repository_api,
            self.images,
            run_in_executor
        )
        self.extension: ExtensionApiHelper = ExtensionApiHelper(extension_id, extension_api, run_in_executor)
        self.generation: GenerationApiHelper = GenerationApiHelper(self.images, self.repositories)


__all__ = [
    "ApiHelper",
    "DownloadedSlotImage",
    "ExtensionApiHelper",
    "GenerationApiHelper",
    "ImagesApiHelper",
    "PollCheckResult",
    "RecipeUiExtraField",
    "RepositoriesApiHelper"
]
