from __future__ import annotations

import posixpath
from typing import Any, Callable, Dict, List, Optional, Sequence, Union

from picteus_extension_sdk.api_helper.images_api_helper import ExecutorRunner, ImagesApiHelper
from picteus_extension_sdk.generated.sdk_models import ImageGenerationRequest, SourceImageLocation
from picteus_extension_sdk.generated.view_kit import UiContainer, UiContainerBuilder
from picteus_ws_client import (
    ApplicationMetadata,
    ApplicationMetadataGeneration,
    ApplicationMetadataItem,
    ApplicationMetadataItemValue,
    GenerationInputSlot,
    GenerationRecipe,
    Image,
    ImageFeature,
    ImageFeatureFormat,
    ImageFeatureType,
    ImageFeatureValue,
    Repository,
    RepositoryApi,
    FileNameCollisionStrategy
)


class RepositoriesApiHelper:
    """High-level async helper wrapping RepositoryApi provisioning and image storage."""

    def __init__(
            self,
            extension_id: str,
            default_repository_name_provider: Callable[[], str],
            repository_api: RepositoryApi,
            images_helper: ImagesApiHelper,
            run_in_executor: ExecutorRunner
    ) -> None:
        self._extension_id: str = extension_id
        self._default_repository_name_provider: Callable[[], str] = default_repository_name_provider
        self._repository_api: RepositoryApi = repository_api
        self._images_helper: ImagesApiHelper = images_helper
        self._run_in_executor: ExecutorRunner = run_in_executor
        self._cached_extension_repository: Optional[Repository] = None

    async def get(self, repository_id: str) -> Repository:
        return await self._run_in_executor(lambda: self._repository_api.repository_get(id=repository_id))

    async def ensure_extension_repository(
            self,
            *,
            name: Optional[str] = None,
            comment: Optional[str] = None,
            should_force_refresh: bool = False
    ) -> Repository:
        if self._cached_extension_repository is not None and not should_force_refresh:
            return self._cached_extension_repository
        resolved_name: str = name if name is not None else self._default_repository_name_provider()
        resolved_comment: str = comment if comment is not None else f"The {resolved_name} repository"
        repository: Repository = await self._run_in_executor(
            lambda: self._repository_api.repository_ensure(
                extension_id=self._extension_id,
                name=resolved_name,
                comment=resolved_comment
            )
        )
        self._cached_extension_repository = repository
        return repository

    async def resolve_source_image_location(self, image_id_or_image: Union[str, Image]) -> SourceImageLocation:
        image: Image = (
            await self._images_helper.get(image_id_or_image)
            if isinstance(image_id_or_image, str)
            else image_id_or_image
        )
        repository: Repository = await self.get(image.repository_id)
        relative_directory_path: Optional[str] = self._extract_relative_directory_path(image.url, repository.url)
        name_without_extension: str = posixpath.splitext(posixpath.basename(image.name))[0]
        return SourceImageLocation(
            repository=repository,
            repositoryId=repository.id,
            relativeDirectoryPath=relative_directory_path,
            nameWithoutExtension=name_without_extension
        )

    async def store_image(
            self,
            *,
            repository_id: str,
            bytes_data: Union[bytes, bytearray],
            name_without_extension: Optional[str] = None,
            relative_directory_path: Optional[str] = None,
            collision_strategy: Optional[FileNameCollisionStrategy] = None,
            parent_id: Optional[str] = None,
            source_url: Optional[str] = None,
            inception_date: Optional[int] = None,
            provider_job_id: Optional[str] = None,
            generation_request: Optional[ImageGenerationRequest] = None,
            recipe: Optional[GenerationRecipe] = None,
            application_metadata_value: Optional[Dict[str, Any]] = None,
            tags: Optional[Sequence[str]] = None,
            with_self_tag: bool = False,
            ui_container: Optional[UiContainer | UiContainerBuilder] = None,
            extra_features: Optional[Sequence[ImageFeature]] = None
    ) -> Image:
        payload_bytes: bytes = bytes(bytes_data) if isinstance(bytes_data, bytearray) else bytes_data
        metadata_payload = application_metadata_value if application_metadata_value is not None else recipe
        resolved_generation: Optional[ApplicationMetadataGeneration] = (
            self._build_application_metadata_generation(generation_request)
            if generation_request is not None
            else None
        )
        resolved_job_id: Optional[str] = generation_request.get("jobId") if generation_request is not None else None
        application_metadata_json: Optional[str] = None
        if metadata_payload is not None:
            application_metadata = ApplicationMetadata(
                items=[
                    ApplicationMetadataItem(
                        extensionId=self._extension_id,
                        generation=resolved_generation,
                        value=ApplicationMetadataItemValue(metadata_payload)
                    )
                ]
            )
            application_metadata_json = application_metadata.to_json()

        stored_image: Image = await self._run_in_executor(
            lambda: self._repository_api.repository_store_image(
                id=repository_id,
                body=payload_bytes,
                name_without_extension=name_without_extension,
                relative_directory_path=relative_directory_path,
                collision_strategy=collision_strategy,
                application_metadata=application_metadata_json,
                parent_id=parent_id,
                source_url=source_url,
                inception_date=inception_date
            )
        )

        tags_to_write: List[str] = []
        if with_self_tag:
            tags_to_write.append(self._extension_id)
        if tags is not None and len(tags) > 0:
            tags_to_write.extend(tags)
        if len(tags_to_write) > 0:
            await self._images_helper.ensure_tags(stored_image.id, tags_to_write)

        combined_extra_features: List[ImageFeature] = [
            *self._build_identity_features(resolved_job_id, provider_job_id),
            *(extra_features if extra_features is not None else [])
        ]

        if recipe is not None:
            await self._images_helper.ensure_recipe(
                stored_image.id,
                recipe,
                ui_container=ui_container,
                extra_features=combined_extra_features if len(combined_extra_features) > 0 else None
            )
        elif len(combined_extra_features) > 0:
            await self._images_helper.ensure_features(stored_image.id, combined_extra_features)

        return stored_image

    @staticmethod
    def _build_application_metadata_generation(
            request: ImageGenerationRequest
    ) -> ApplicationMetadataGeneration:
        ai_model = request["aiModel"]
        ai_model_technical_id: str = (
            ai_model["technicalId"] if isinstance(ai_model, dict) else ai_model.technical_id
        )
        input_slots = [
            slot
            for slot in (request.get("inputSlots") or [])
            if len(slot.assets if isinstance(slot, GenerationInputSlot) else (slot.get("assets") or [])) > 0
        ]
        return ApplicationMetadataGeneration(
            aiModelTechnicalId=ai_model_technical_id,
            inputSlots=input_slots or None
        )

    @staticmethod
    def _build_identity_features(job_id: Optional[str], provider_job_id: Optional[str]) -> List[ImageFeature]:
        identity_features: List[ImageFeature] = []
        for feature_name, feature_value in (
                ("jobId", job_id),
                ("providerJobId", provider_job_id)
        ):
            if feature_value is not None:
                identity_features.append(
                    ImageFeature(
                        type=ImageFeatureType.IDENTITY,
                        format=ImageFeatureFormat.STRING,
                        name=feature_name,
                        value=ImageFeatureValue(feature_value)
                    )
                )
        return identity_features

    @staticmethod
    def _extract_relative_directory_path(image_url: str, repository_url: str) -> Optional[str]:
        normalized_image_url: str = image_url.replace("\\", "/")
        normalized_repository_url: str = repository_url.replace("\\", "/").rstrip("/")
        prefix: str = f"{normalized_repository_url}/"
        if not normalized_image_url.startswith(prefix):
            return None
        relative_file_path: str = normalized_image_url[len(prefix):]
        directory_path: str = posixpath.dirname(relative_file_path)
        if directory_path == "." or len(directory_path) == 0:
            return None
        return directory_path
