import asyncio
import io
import os
from typing import List, Optional

import torch
from PIL import Image
from PIL.ImageFile import ImageFile
from diffusers import StableDiffusionUpscalePipeline
from diffusers.utils import load_image
from picteus_extension_sdk import PicteusExtension, Communicator, SettingsValue, SetupReason, IntentImage, \
    ImagesIntent, IntentImages, Helper, CommandParameters, IntentImagesContent
from picteus_ws_client import Image as PicteusImage, ImageFormat, GenerationRecipe, \
    GenerationRecipePrompt, InstructionsPrompt, PromptKind

os.environ["HF_HOME"] = PicteusExtension.get_cache_directory_path()
from transformers import Pipeline


class StableDiffusionUpscalerExtension(PicteusExtension):

    def __init__(self) -> None:
        super().__init__()
        self._model: str = "stabilityai/stable-diffusion-x4-upscaler"
        self._maximum_pixels: Optional[int]
        self._pipeline: Optional[Pipeline] = None

    async def on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None:
        self._maximum_pixels = value.get("maximumPixels", 25_000)

    async def on_images_command(self, communicator: Communicator, command_id: str, image_ids: List[str],
                                parameters: CommandParameters) -> None:
        if command_id == "upscale":
            new_images: List[IntentImage] = []
            for image_id in image_ids:
                communicator.for_entity({"type": "image", "id": image_id})
                new_image = await self._handle_image(communicator, image_id)
                if new_image is not None:
                    new_images.append(IntentImage(new_image.id))
            if len(new_images) > 0:
                await communicator.launch_intent(ImagesIntent(images=
                                                              IntentImages(images=new_images,
                                                                           content=IntentImagesContent(
                                                                               title="Upscaled images",
                                                                               subtitle=f"{len(new_images)} image{'s' if len(new_images) >= 2 else ''} upscaled",
                                                                               description="These are the upscaled images"))))

    async def _handle_image(self, communicator: Communicator, image_id: str) -> PicteusImage | None:
        api_helper = self.get_api_helper()
        communicator.send_log(f"Retrieving the image", "debug")
        image: PicteusImage = await api_helper.images.get(image_id)
        communicator.send_log(f"Upscaling the image with URL '{image.url}'", "info")
        surface_pixels = image.dimensions.width * image.dimensions.height
        if surface_pixels > self._maximum_pixels:
            communicator.send_log(
                f"Cannot upscale an image with more than {self._maximum_pixels} pixels. Please go to the extension settings to change that limit.",
                "error")
            return None

        source_location = await api_helper.repositories.resolve_source_image_location(image)
        image_bytes: bytes = await api_helper.images.download_bytes(
            image_id,
            format=ImageFormat.PNG,
            strip_metadata=True
        )
        image_file: ImageFile = Image.open(io.BytesIO(image_bytes))
        new_image: ImageFile = await self.run_in_executor(lambda: self._upscale_image(image_file))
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
            recipe=recipe
        )
        return stored_image

    def _upscale_image(self, pil_image: ImageFile, prompt: str = "") -> ImageFile:
        self._ensure_pipeline()
        diffusers_image = load_image(pil_image)
        return self._pipeline(image=diffusers_image, prompt=prompt).images[0]

    def _ensure_pipeline(self) -> None:
        if self._pipeline is None:
            self._pipeline = StableDiffusionUpscalePipeline.from_pretrained(self._model,
                                                                            torch_dtype=torch.float16,
                                                                            cache_dir=self.get_cache_directory_path())

            device: str = "cuda" if torch.cuda.is_available() else ("mps" if torch.mps.is_available() else "cpu")
            self._pipeline = self._pipeline.to(device)


asyncio.run(StableDiffusionUpscalerExtension().run())
