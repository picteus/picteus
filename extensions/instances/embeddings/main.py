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

        diagnostics: List[Diagnostic] = []
        if not status.is_clip_downloaded:
            diagnostics.append(
                Diagnostic(
                    severity=DiagnosticSeverity.WARNING,
                    concern=DiagnosticConcern.PREREQUISITE,
                    title="CLIP model tensor file is not downloaded",
                    explanation=f"The tensor file for the CLIP model ('{EmbeddingsEngine.CLIP_MODEL_NAME}') was not found in the local cache directory ('{status.cache_directory_path}').",
                    action="Compute CLIP image or text embeddings to download the model automatically (requires an internet connection)."
                )
            )
        if not status.is_dino_downloaded:
            diagnostics.append(
                Diagnostic(
                    severity=DiagnosticSeverity.WARNING,
                    concern=DiagnosticConcern.PREREQUISITE,
                    title="DINO v2 model tensor files are not downloaded",
                    explanation=f"The tensor files for the DINO v2 model ('{EmbeddingsEngine.DINO_MODEL_NAME}') were not found in the local cache directory ('{status.cache_directory_path}').",
                    action="Compute DINO v2 image embeddings to download the model automatically (requires an internet connection)."
                )
            )

        information: Optional[Information] = None
        if status.are_all_downloaded:
            information = Information(
                content=f"The **Embeddings** extension is operational: both the **CLIP** (`{EmbeddingsEngine.CLIP_MODEL_NAME}`) and **DINO v2** (`{EmbeddingsEngine.DINO_MODEL_NAME}`) model tensor files are downloaded and ready."
            )
        elif status.is_clip_downloaded:
            information = Information(
                content=f"The **CLIP** (`{EmbeddingsEngine.CLIP_MODEL_NAME}`) model tensor file is downloaded and ready."
            )
        elif status.is_dino_downloaded:
            information = Information(
                content=f"The **DINO v2** (`{EmbeddingsEngine.DINO_MODEL_NAME}`) model tensor files are downloaded and ready."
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
        if not clip_requested and not dino_requested:
            return
        await self._compute_image_embeddings(communicator, image_id, clip_requested, dino_requested)
        await self.run_in_executor(self.engine.clean_up_device_memory)

    async def on_process_command(self, communicator: Communicator, command_id: str,
                                 parameters: CommandParameters) -> None:
        if command_id == "compute":
            collection_id: int = parameters["collectionId"]
            clip_enabled: bool = parameters["clipEnabled"]
            dino_enabled: bool = parameters["dinoEnabled"]
            search_result = await self.run_in_executor(
                lambda: self.get_image_api().image_search_ids(
                    search_parameters=SearchParameters(collection_id=collection_id)))
            items = search_result.items
            communicator.send_log(
                f"Found {len(items)} images in the collection with id '{collection_id}': now, computing their embeddings…",
                "info")
            await self._compute_images_embeddings(communicator, items, clip_enabled, dino_enabled)

    async def on_compute_text_embeddings(self, communicator: Communicator, text: str,
                                         ai_model: Optional[AiModel] = None) -> list[float]:
        communicator.send_log(f"Computing text embeddings for the text '{text}'", "info")
        did_load_models = await self.run_in_executor(lambda: self.engine.ensure_models(True, False))
        if did_load_models:
            await self.on_assess(communicator, {})
        result = await self.run_in_executor(lambda: self.engine.compute_clip_text_embedding(text))
        await self.run_in_executor(self.engine.clean_up_device_memory)
        return result

    async def _compute_images_embeddings(self, communicator: Communicator, ids: List[str], clip_enabled: bool,
                                         dino_enabled: bool) -> None:
        images_count = len(ids)
        for index, image_id in enumerate(ids):
            percentage = int(((index + 1) / images_count) * 100)
            communicator.for_entity({"type": "image", "id": image_id})
            communicator.send_log(
                f"Processing the image at index {index + 1}/{images_count} ({percentage}%), image",
                "info")
            try:
                await self._compute_image_embeddings(communicator, image_id, clip_enabled, dino_enabled)
            except Exception as exception:
                communicator.send_log(f"Failed to process the image. Reason: '{exception}'",
                                      "error")
        await self.run_in_executor(self.engine.clean_up_device_memory)

    async def _compute_image_embeddings(self, communicator: Communicator, image_id: str, clip_enabled: bool,
                                        dino_enabled: bool) -> None:
        async with self._get_semaphore():
            image: bytearray = await self.run_in_executor(
                lambda: self.get_image_api().image_download(id=image_id, format=ImageFormat.PNG, width=256,
                                                            height=256, resize_render=ImageResizeRender.OUTBOX,
                                                            strip_metadata=True))
            pil_image: ImageFile = Image.open(io.BytesIO(image))
            try:
                did_load_models = await self.run_in_executor(
                    lambda: self.engine.ensure_models(clip_enabled, dino_enabled))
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
