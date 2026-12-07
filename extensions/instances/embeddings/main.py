import asyncio
import io
import os
from typing import Optional, List

from PIL import Image
from PIL.ImageFile import ImageFile
from picteus_extension_sdk import PicteusExtension, Communicator, Versions, \
    CommandParameters, ComputeImageEmbedding, SettingsValue, SetupReason
from picteus_ws_client import ImageFormat, ImageEmbedding, ImageResizeRender, SearchParameters, \
    AiModelModality, Report, Information, Diagnostic, DiagnosticSeverity, DiagnosticConcern, AiModel

from embeddings_engine import EmbeddingsEngine

os.environ["HF_HOME"] = PicteusExtension.get_cache_directory_path()


class Embeddings(PicteusExtension):

    def __init__(self) -> None:
        super().__init__()
        self.semaphore: Optional[asyncio.Semaphore] = None
        self.engine = EmbeddingsEngine(PicteusExtension.get_cache_directory_path())

    async def on_initialize(self) -> bool:
        self.semaphore = asyncio.Semaphore(1)
        return True

    async def on_upgrade(self, communicator: Communicator, versions: Versions) -> None:
        pass

    async def on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None:
        await self.on_assess(communicator, value)

    async def on_assess(self, communicator: Communicator, value: SettingsValue) -> None:
        status = await self.run_in_executor(self.engine.get_models_status)

        models_overview = [
            (f"**CLIP** (`{EmbeddingsEngine.CLIP_MODEL_NAME}`)", status.is_clip_downloaded),
            (f"**DINO v2** (`{EmbeddingsEngine.DINO_MODEL_NAME}`)", status.is_dino_downloaded),
            (f"**SigLIP 2** (`{EmbeddingsEngine.SIGLIP2_MODEL_NAME}`)", status.is_siglip2_downloaded),
        ]
        ready_models = [label for label, is_downloaded in models_overview if is_downloaded]
        missing_models = [label for label, is_downloaded in models_overview if not is_downloaded]

        diagnostics: List[Diagnostic] = []
        information: Optional[Information] = None

        if not status.are_any_downloaded:
            diagnostics.append(
                Diagnostic(
                    severity=DiagnosticSeverity.WARNING,
                    concern=DiagnosticConcern.PREREQUISITE,
                    title="No embedding AI model tensor files are downloaded",
                    explanation=(
                        f"None of the AI model tensor files (CLIP '{EmbeddingsEngine.CLIP_MODEL_NAME}', "
                        f"DINO v2 '{EmbeddingsEngine.DINO_MODEL_NAME}', SigLIP 2 '{EmbeddingsEngine.SIGLIP2_MODEL_NAME}') "
                        f"were found in the local cache directory ('{status.cache_directory_path}')."
                    ),
                    action="Compute image or text embeddings with any model to download its tensor files automatically (requires an internet connection)."
                )
            )
        elif status.are_all_downloaded:
            information = Information(
                content=(
                    f"The **Embeddings** extension is operational: all AI model tensor files "
                    f"({', '.join(ready_models)}) are downloaded and ready."
                )
            )
        else:
            information = Information(
                content=(
                    "The **Embeddings** extension is operational.\n\n"
                    f"- **Ready**: {', '.join(ready_models)}\n"
                    f"- **Not yet downloaded**: {', '.join(missing_models)} "
                    "(downloaded automatically on first use; requires an internet connection)."
                )
            )

        await self.run_in_executor(
            lambda: self.get_extension_api().extension_set_report(
                id=self.extension_id,
                report=Report(information=information, diagnostics=diagnostics)
            )
        )

    async def on_declare_ai_models(self, communicator: Communicator, value: SettingsValue) -> None:
        await self.run_in_executor(
            lambda: self.get_extension_api().extension_set_ai_models(
                id=self.extension_id,
                ai_model=[
                    AiModel(
                        technical_id=EmbeddingsEngine.CLIP_TECHNICAL_ID,
                        name="CLIP",
                        comment="Computes image and text embeddings with ViT-B/32",
                        modalities=[AiModelModality.IMAGE_DOT_EMBEDDINGS, AiModelModality.TEXT_DOT_EMBEDDINGS]
                    ),
                    AiModel(
                        technical_id=EmbeddingsEngine.DINO_TECHNICAL_ID,
                        name="DINO v2",
                        comment="Computes image embeddings with DINO v2",
                        modalities=[AiModelModality.IMAGE_DOT_EMBEDDINGS]
                    ),
                    AiModel(
                        technical_id=EmbeddingsEngine.SIGLIP2_TECHNICAL_ID,
                        name="SigLIP 2",
                        comment="Computes multilingual image and text embeddings with SigLIP 2 (ViT-B/16, 256px)",
                        modalities=[AiModelModality.IMAGE_DOT_EMBEDDINGS, AiModelModality.TEXT_DOT_EMBEDDINGS]
                    )
                ]
            )
        )

    async def on_compute_image_embeddings(self, communicator: Communicator, image_id: str,
                                          embeddings: List[ComputeImageEmbedding]) -> None:
        clip_requested = any(
            embedding.get("aiModel", {}).get("technicalId") == EmbeddingsEngine.CLIP_TECHNICAL_ID
            for embedding in embeddings)
        dino_requested = any(
            embedding.get("aiModel", {}).get("technicalId") == EmbeddingsEngine.DINO_TECHNICAL_ID
            for embedding in embeddings)
        siglip2_requested = any(
            embedding.get("aiModel", {}).get("technicalId") == EmbeddingsEngine.SIGLIP2_TECHNICAL_ID
            for embedding in embeddings)
        if not clip_requested and not dino_requested and not siglip2_requested:
            return
        await self._compute_image_embeddings(communicator, image_id, clip_requested, dino_requested, siglip2_requested)
        await self.run_in_executor(self.engine.clean_up_device_memory)

    async def on_process_command(self, communicator: Communicator, command_id: str,
                                 parameters: CommandParameters) -> None:
        if command_id == "compute":
            collection_id: int = parameters["collectionId"]
            clip_enabled: bool = parameters["clipEnabled"]
            dino_enabled: bool = parameters["dinoEnabled"]
            siglip2_enabled: bool = parameters.get("siglip2Enabled", False)
            search_result = await self.run_in_executor(
                lambda: self.get_image_api().image_search_ids(
                    search_parameters=SearchParameters(collection_id=collection_id)))
            items = search_result.items
            communicator.send_log(
                f"Found {len(items)} images in the collection with id '{collection_id}': now, computing their embeddings…",
                "info")
            await self._compute_images_embeddings(communicator, items, clip_enabled, dino_enabled, siglip2_enabled)

    async def on_compute_text_embeddings(self, communicator: Communicator, text: str,
                                         ai_model: Optional[AiModel] = None) -> list[float]:
        technical_id: Optional[str] = None
        if isinstance(ai_model, dict):
            technical_id = ai_model.get("technicalId") or ai_model.get("technical_id")
        elif ai_model is not None:
            technical_id = getattr(ai_model, "technical_id", None) or getattr(ai_model, "technicalId", None)

        if technical_id is None:
            technical_id = EmbeddingsEngine.CLIP_TECHNICAL_ID

        communicator.send_log(
            f"Computing text embeddings with '{technical_id}' for the text '{text}'",
            "info"
        )
        try:
            if technical_id == EmbeddingsEngine.CLIP_TECHNICAL_ID:
                did_load_models = await self.run_in_executor(
                    lambda: self.engine.ensure_models(clip_enabled=True))
                if did_load_models:
                    await self.on_assess(communicator, {})
                return await self.run_in_executor(lambda: self.engine.compute_clip_text_embedding(text))

            if technical_id == EmbeddingsEngine.SIGLIP2_TECHNICAL_ID:
                did_load_models = await self.run_in_executor(
                    lambda: self.engine.ensure_models(siglip2_enabled=True))
                if did_load_models:
                    await self.on_assess(communicator, {})
                return await self.run_in_executor(lambda: self.engine.compute_siglip2_text_embedding(text))

            error_message = f"Unsupported AI model '{technical_id}' for text embeddings"
            communicator.send_log(error_message, "error")
            raise ValueError(error_message)
        finally:
            await self.run_in_executor(self.engine.clean_up_device_memory)

    async def _compute_images_embeddings(self, communicator: Communicator, ids: List[str], clip_enabled: bool,
                                         dino_enabled: bool, siglip2_enabled: bool = False) -> None:
        images_count = len(ids)
        for index, image_id in enumerate(ids):
            percentage = int(((index + 1) / images_count) * 100)
            communicator.for_entity({"type": "image", "id": image_id})
            communicator.send_log(
                f"Processing the image at index {index + 1}/{images_count} ({percentage}%), image",
                "info")
            try:
                await self._compute_image_embeddings(
                    communicator, image_id, clip_enabled, dino_enabled, siglip2_enabled)
            except Exception as exception:
                communicator.send_log(f"Failed to process the image. Reason: '{exception}'",
                                      "error")
        await self.run_in_executor(self.engine.clean_up_device_memory)

    async def _compute_image_embeddings(self, communicator: Communicator, image_id: str, clip_enabled: bool,
                                        dino_enabled: bool, siglip2_enabled: bool = False) -> None:
        async with self._get_semaphore():
            image: bytearray = await self.run_in_executor(
                lambda: self.get_image_api().image_download(id=image_id, format=ImageFormat.PNG, width=256,
                                                            height=256, resize_render=ImageResizeRender.OUTBOX,
                                                            strip_metadata=True))
            pil_image: ImageFile = Image.open(io.BytesIO(image))
            try:
                did_load_models = await self.run_in_executor(
                    lambda: self.engine.ensure_models(
                        clip_enabled=clip_enabled,
                        dino_enabled=dino_enabled,
                        siglip2_enabled=siglip2_enabled
                    ))
                if did_load_models:
                    await self.on_assess(communicator, {})

                new_embeddings: List[ImageEmbedding] = []

                if clip_enabled:
                    communicator.send_log("Computing the CLIP image embeddings for the image", "info")
                    image_embedding: list[float] = await self.run_in_executor(
                        lambda: self.engine.compute_clip_image_embedding(pil_image))
                    new_embeddings.append(
                        ImageEmbedding(id=EmbeddingsEngine.CLIP_TECHNICAL_ID, values=image_embedding))

                if dino_enabled:
                    communicator.send_log("Computing the DINO image embeddings for the image", "info")
                    dino_embedding: list[float] = await self.run_in_executor(
                        lambda: self.engine.compute_dino_image_embedding(pil_image))
                    new_embeddings.append(
                        ImageEmbedding(id=EmbeddingsEngine.DINO_TECHNICAL_ID, values=dino_embedding))

                if siglip2_enabled:
                    communicator.send_log("Computing the SigLIP 2 image embeddings for the image", "info")
                    siglip2_embedding: list[float] = await self.run_in_executor(
                        lambda: self.engine.compute_siglip2_image_embedding(pil_image))
                    new_embeddings.append(
                        ImageEmbedding(id=EmbeddingsEngine.SIGLIP2_TECHNICAL_ID, values=siglip2_embedding))
            finally:
                pil_image.close()

            if len(new_embeddings) > 0:
                await self.run_in_executor(
                    lambda: self.get_image_api().image_ensure_embeddings(id=image_id, extension_id=self.extension_id,
                                                                         image_embedding=new_embeddings))

    def _get_semaphore(self) -> asyncio.Semaphore:
        if self.semaphore is None:
            self.semaphore = asyncio.Semaphore(1)
        return self.semaphore


asyncio.run(Embeddings().run())
