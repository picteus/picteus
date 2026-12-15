from __future__ import annotations

import base64
import json
from typing import Any, Awaitable, Callable, Dict, List, Optional, Sequence, TypeVar

from picteus_extension_sdk.generated.sdk_models import (
    CaptionFeatureInput,
    DownloadedImageBase64
)
from picteus_extension_sdk.generated.view_kit import UiContainer, UiContainerBuilder
from picteus_ws_client import (
    ApplicationMetadata,
    GenerationRecipe,
    Image,
    ImageApi,
    ImageEmbedding,
    ImageFeature,
    ImageFeatureFormat,
    ImageFeatureType,
    ImageFeatureValue,
    ImageFormat,
    ImageMetadata,
    ImageResizeRender
)

ResultType = TypeVar("ResultType")
ExecutorRunner = Callable[[Callable[[], ResultType]], Awaitable[ResultType]]

IMAGE_FORMAT_TO_MIME_TYPE: Dict[ImageFormat, str] = {
    ImageFormat.PNG: "image/png",
    ImageFormat.JPEG: "image/jpeg",
    ImageFormat.WEBP: "image/webp",
    ImageFormat.GIF: "image/gif",
    ImageFormat.AVIF: "image/avif",
    ImageFormat.HEIF: "image/heif"
}


class ImagesApiHelper:
    """High-level async helper wrapping extension-scoped ImageApi operations."""

    def __init__(self, extension_id: str, image_api: ImageApi, run_in_executor: ExecutorRunner) -> None:
        self._extension_id: str = extension_id
        self._image_api: ImageApi = image_api
        self._run_in_executor: ExecutorRunner = run_in_executor

    async def get(self, image_id: str) -> Image:
        return await self._run_in_executor(lambda: self._image_api.image_get(id=image_id))

    async def download_bytes(
            self,
            image_id: str,
            *,
            format: Optional[ImageFormat] = None,
            width: Optional[int] = None,
            height: Optional[int] = None,
            edge: Optional[int] = None,
            resize_render: Optional[ImageResizeRender] = None,
            strip_metadata: Optional[bool] = None
    ) -> bytes:
        resolved_width: Optional[int] = width if width is not None else edge
        resolved_height: Optional[int] = height if height is not None else edge
        resolved_resize_render: Optional[ImageResizeRender] = (
            resize_render
            if resize_render is not None
            else (ImageResizeRender.OUTBOX if edge is not None else None)
        )
        resolved_strip_metadata: Optional[bool] = (
            strip_metadata
            if strip_metadata is not None
            else (True if edge is not None else None)
        )
        downloaded: bytearray = await self._run_in_executor(
            lambda: self._image_api.image_download(
                id=image_id,
                format=format,
                width=resolved_width,
                height=resolved_height,
                resize_render=resolved_resize_render,
                strip_metadata=resolved_strip_metadata
            )
        )
        return bytes(downloaded)

    async def download_base64(
            self,
            image_id: str,
            *,
            format: Optional[ImageFormat] = None,
            width: Optional[int] = None,
            height: Optional[int] = None,
            edge: Optional[int] = None,
            resize_render: Optional[ImageResizeRender] = None,
            strip_metadata: Optional[bool] = None
    ) -> DownloadedImageBase64:
        image_bytes: bytes = await self.download_bytes(
            image_id,
            format=format,
            width=width,
            height=height,
            edge=edge,
            resize_render=resize_render,
            strip_metadata=strip_metadata
        )
        mime_type: str = (
            IMAGE_FORMAT_TO_MIME_TYPE[format]
            if format is not None and format in IMAGE_FORMAT_TO_MIME_TYPE
            else "application/octet-stream"
        )
        return DownloadedImageBase64(
            base64=base64.b64encode(image_bytes).decode("ascii"),
            mimeType=mime_type
        )

    async def get_tags(self, image_id: str) -> List[str]:
        return await self._run_in_executor(
            lambda: self._image_api.image_get_tags(id=image_id, extension_id=self._extension_id)
        )

    async def set_tags(self, image_id: str, tags: Sequence[str]) -> None:
        unique_tags: List[str] = list(dict.fromkeys(tags))
        await self._run_in_executor(
            lambda: self._image_api.image_set_tags(
                id=image_id,
                extension_id=self._extension_id,
                request_body=unique_tags
            )
        )

    async def ensure_tags(self, image_id: str, tags: Sequence[str]) -> None:
        unique_tags: List[str] = list(dict.fromkeys(tags))
        if len(unique_tags) == 0:
            return
        await self._run_in_executor(
            lambda: self._image_api.image_ensure_tags(
                id=image_id,
                extension_id=self._extension_id,
                request_body=unique_tags
            )
        )

    async def set_self_tag(self, image_id: str, is_enabled: bool) -> None:
        await self.set_tags(image_id, [self._extension_id] if is_enabled else [])

    async def get_features(self, image_id: str) -> List[ImageFeature]:
        return await self._run_in_executor(
            lambda: self._image_api.image_get_features(id=image_id, extension_id=self._extension_id)
        )

    async def set_features(self, image_id: str, features: Sequence[ImageFeature]) -> None:
        feature_list: List[ImageFeature] = list(features)
        await self._run_in_executor(
            lambda: self._image_api.image_set_features(
                id=image_id,
                extension_id=self._extension_id,
                image_feature=feature_list
            )
        )

    async def ensure_features(self, image_id: str, features: Sequence[ImageFeature]) -> None:
        feature_list: List[ImageFeature] = list(features)
        if len(feature_list) == 0:
            return
        await self._run_in_executor(
            lambda: self._image_api.image_ensure_features(
                id=image_id,
                extension_id=self._extension_id,
                image_feature=feature_list
            )
        )

    async def set_captions(self, image_id: str, captions: Sequence[CaptionFeatureInput]) -> None:
        features: List[ImageFeature] = self._build_caption_features(captions)
        await self.set_features(image_id, features)

    async def ensure_captions(self, image_id: str, captions: Sequence[CaptionFeatureInput]) -> None:
        features: List[ImageFeature] = self._build_caption_features(captions)
        await self.ensure_features(image_id, features)

    async def ensure_recipe(
            self,
            image_id: str,
            recipe: GenerationRecipe,
            *,
            ui_container: Optional[UiContainer | UiContainerBuilder] = None,
            extra_features: Optional[Sequence[ImageFeature]] = None
    ) -> None:
        features: List[ImageFeature] = self._build_recipe_features(recipe, ui_container, extra_features)
        await self.ensure_features(image_id, features)

    async def set_recipe(
            self,
            image_id: str,
            recipe: GenerationRecipe,
            *,
            ui_container: Optional[UiContainer | UiContainerBuilder] = None,
            extra_features: Optional[Sequence[ImageFeature]] = None
    ) -> None:
        features: List[ImageFeature] = self._build_recipe_features(recipe, ui_container, extra_features)
        await self.set_features(image_id, features)

    async def ensure_embeddings(self, image_id: str, embeddings: Sequence[ImageEmbedding]) -> None:
        embedding_list: List[ImageEmbedding] = list(embeddings)
        if len(embedding_list) == 0:
            return
        await self._run_in_executor(
            lambda: self._image_api.image_ensure_embeddings(
                id=image_id,
                extension_id=self._extension_id,
                image_embedding=embedding_list
            )
        )

    async def get_metadata(self, image_id: str) -> ImageMetadata:
        return await self._run_in_executor(lambda: self._image_api.image_get_metadata(id=image_id))

    async def get_metadata_json(self, image_id: str) -> Optional[Dict[str, Any]]:
        metadata: ImageMetadata = await self.get_metadata(image_id)
        if metadata.all is None:
            return None
        return json.loads(metadata.all)

    async def get_application_metadata(self, image_id: str) -> ApplicationMetadata:
        return await self._run_in_executor(
            lambda: self._image_api.image_get_application_metadata(id=image_id)
        )

    @staticmethod
    def _build_caption_features(captions: Sequence[CaptionFeatureInput]) -> List[ImageFeature]:
        features: List[ImageFeature] = []
        for caption in captions:
            caption_value: str = caption["value"]
            if len(caption_value) > 0:
                features.append(
                    ImageFeature(
                        type=ImageFeatureType.CAPTION,
                        format=ImageFeatureFormat.STRING,
                        name=caption["modelTechnicalId"],
                        value=ImageFeatureValue(caption_value)
                    )
                )
        return features

    @staticmethod
    def _build_recipe_features(
            recipe: GenerationRecipe,
            ui_container: Optional[UiContainer | UiContainerBuilder],
            extra_features: Optional[Sequence[ImageFeature]]
    ) -> List[ImageFeature]:
        features: List[ImageFeature] = [
            ImageFeature(
                type=ImageFeatureType.RECIPE,
                format=ImageFeatureFormat.JSON,
                value=ImageFeatureValue(recipe.to_json())
            )
        ]
        if ui_container is not None:
            features.append(
                ImageFeature(
                    type=ImageFeatureType.RECIPE,
                    format=ImageFeatureFormat.UI,
                    value=ImageFeatureValue(ui_container.to_json())
                )
            )
        if extra_features is not None and len(extra_features) > 0:
            features.extend(extra_features)
        return features
