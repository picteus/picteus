import asyncio
import io
import os
from typing import Any, List, Optional

from PIL import Image
from PIL.ImageFile import ImageFile
from picteus_extension_sdk import PicteusExtension, Communicator, SettingsValue, SetupReason, IntentImage, \
    ImagesIntent, IntentImages, Helper, CommandParameters, IntentImagesContent
from picteus_ws_client import Image as PicteusImage, ImageFormat, GenerationRecipe, \
    InstructionsPrompt, PromptKind, GenerationRecipePrompt

os.environ["HF_HOME"] = PicteusExtension.get_cache_directory_path()


class BriaExtension(PicteusExtension):

    def __init__(self) -> None:
        super().__init__()
        self._model: str = "briaai/RMBG-1.4"
        self._pipe: Optional[Any] = None

    async def on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None:
        pass

    async def on_images_command(self, communicator: Communicator, command_id: str, image_ids: List[str],
                                parameters: CommandParameters) -> None:
        if command_id == "removeBackground":
            new_images: List[IntentImage] = []
            for image_id in image_ids:
                new_image = await self._handle_image(communicator, image_id)
                if new_image is not None:
                    new_images.append(IntentImage(new_image.id))
            if len(new_images) > 0:
                await communicator.launch_intent(ImagesIntent(images=
                                                              IntentImages(images=new_images,
                                                                           content=IntentImagesContent(
                                                                               title="Background-less images",
                                                                               subtitle=f"{len(new_images)} image{'s' if len(new_images) >= 2 else ''} handled",
                                                                               description="These are the images without background."))))

    async def _handle_image(self, communicator: Communicator, image_id: str) -> PicteusImage | None:
        api_helper = self.get_api_helper()
        image: PicteusImage = await api_helper.images.get(image_id)
        communicator.send_log(f"Removing the background of the image with URL '{image.url}'", "info")

        source_location = await api_helper.repositories.resolve_source_image_location(image)
        image_bytes: bytes = await api_helper.images.download_bytes(
            image_id,
            format=ImageFormat.PNG,
            strip_metadata=True
        )
        image_file: ImageFile = Image.open(io.BytesIO(image_bytes))
        new_image: ImageFile = await self.run_in_executor(lambda: self._remove_image_background(image_file))
        scaled_image_bytes_array = io.BytesIO()
        new_image.save(scaled_image_bytes_array, format="PNG")
        new_image_bytes = scaled_image_bytes_array.getvalue()
        recipe: GenerationRecipe = GenerationRecipe(schemaVersion=Helper.GENERATION_RECIPE_SCHEMA_VERSION,
                                                    software=PicteusExtension.SOFTWARE,
                                                    modelTags=[self._model], inputAssets=[image.id],
                                                    aspectRatio=image.dimensions.width / image.dimensions.height,
                                                    prompt=GenerationRecipePrompt(
                                                        InstructionsPrompt(kind=PromptKind.INSTRUCTIONS, value={})))
        stored_image: PicteusImage = await api_helper.repositories.store_image(
            repository_id=source_location.repositoryId,
            bytes_data=new_image_bytes,
            relative_directory_path=source_location.relativeDirectoryPath,
            parent_id=image.id,
            recipe=recipe,
            with_self_tag=True
        )
        return stored_image

    def _remove_image_background(self, pil_image: ImageFile) -> ImageFile:
        self._ensure_pipeline()
        pillow_image: ImageFile = self._pipe(pil_image, return_mask=False)
        return pillow_image

    def _ensure_pipeline(self) -> None:
        from transformers import pipeline
        if self._pipe is None:
            self._pipe = pipeline(task="image-segmentation", model=self._model, trust_remote_code=True,
                                  cache_dir=PicteusExtension.get_cache_directory_path())


asyncio.run(BriaExtension().run())
