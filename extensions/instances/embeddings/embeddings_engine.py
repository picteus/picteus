from __future__ import annotations

import logging
import os
import ssl
import threading
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Callable, Optional

if TYPE_CHECKING:
    from PIL.ImageFile import ImageFile


@dataclass(frozen=True)
class EmbeddingModelsStatus:
    cache_directory_path: str
    is_clip_downloaded: bool
    is_dino_downloaded: bool

    @property
    def are_all_downloaded(self) -> bool:
        return self.is_clip_downloaded and self.is_dino_downloaded


class EmbeddingsEngine:
    """Manages CLIP and DINO v2 cache checks, lazy model loading, and inference.

    Heavy ML dependencies (torch, clip, transformers) are deliberately imported
    lazily inside methods rather than at module import time so extension startup
    and on_assess() remain fast and avoid PyTorch's initialization memory footprint.
    """

    CLIP_TECHNICAL_ID: str = "clip"
    CLIP_MODEL_NAME: str = "ViT-B/32"
    CLIP_TENSOR_FILE_NAME: str = "ViT-B-32.pt"

    DINO_TECHNICAL_ID: str = "dino"
    DINO_MODEL_NAME: str = "facebook/dinov2-base"

    def __init__(self, cache_directory_path: str) -> None:
        self._cache_directory_path: str = cache_directory_path
        self._models_lock = threading.Lock()
        self._device: Optional[str] = None
        self._clip_model: Any = None
        self._clip_preprocess: Optional[Callable] = None
        self._dino_model: Any = None
        self._dino_processor: Optional[Callable] = None

    @property
    def cache_directory_path(self) -> str:
        return self._cache_directory_path

    @property
    def is_clip_loaded(self) -> bool:
        return self._clip_model is not None

    @property
    def is_dino_loaded(self) -> bool:
        return self._dino_model is not None

    def get_models_status(self) -> EmbeddingModelsStatus:
        return EmbeddingModelsStatus(
            cache_directory_path=self._cache_directory_path,
            is_clip_downloaded=self.is_clip_model_downloaded(),
            is_dino_downloaded=self.is_dino_model_downloaded()
        )

    def is_clip_model_downloaded(self) -> bool:
        clip_tensor_path = os.path.join(self._cache_directory_path, EmbeddingsEngine.CLIP_TENSOR_FILE_NAME)
        return os.path.isfile(clip_tensor_path) and os.path.getsize(clip_tensor_path) > 0

    def is_dino_model_downloaded(self) -> bool:
        from huggingface_hub import try_to_load_from_cache

        def is_cached_file_present(filename: str, require_non_empty: bool = False) -> bool:
            cached_path = try_to_load_from_cache(
                repo_id=EmbeddingsEngine.DINO_MODEL_NAME,
                filename=filename,
                cache_dir=self._cache_directory_path
            )
            if not isinstance(cached_path, str) or not os.path.isfile(cached_path):
                return False
            if require_non_empty:
                return os.path.getsize(cached_path) > 0
            return True

        has_weights = is_cached_file_present("model.safetensors", require_non_empty=True) \
            or is_cached_file_present("pytorch_model.bin", require_non_empty=True)
        has_config = is_cached_file_present("config.json")
        has_preprocessor_config = is_cached_file_present("preprocessor_config.json")
        return has_weights and has_config and has_preprocessor_config

    def ensure_models(self, clip_enabled: bool, dino_enabled: bool) -> bool:
        """Ensures the requested models are loaded into memory.

        Returns True if at least one model was newly loaded during this call.
        """
        if not clip_enabled and not dino_enabled:
            return False

        did_load_model = False
        with self._models_lock:
            if self._device is None:
                torch = self._import_torch()
                self._device = "cuda" if torch.cuda.is_available() else ("mps" if torch.mps.is_available() else "cpu")

            if clip_enabled and self._clip_model is None:
                self._load_clip_model()
                did_load_model = True

            if dino_enabled and self._dino_model is None:
                self._load_dino_model()
                did_load_model = True

        return did_load_model

    def compute_clip_image_embedding(self, image: ImageFile) -> list[float]:
        if self._clip_model is None:
            self.ensure_models(clip_enabled=True, dino_enabled=False)
        torch = self._import_torch()
        image_preprocess = self._clip_preprocess(image).unsqueeze(0).to(self._device)
        with torch.no_grad():
            image_features = self._clip_model.encode_image(image_preprocess)
        return image_features.cpu().detach().numpy().tolist()[0]

    def compute_clip_text_embedding(self, text: str) -> list[float]:
        if self._clip_model is None:
            self.ensure_models(clip_enabled=True, dino_enabled=False)
        import clip
        torch = self._import_torch()
        tokens = clip.tokenize([text]).to(self._device)
        with torch.no_grad():
            text_features = self._clip_model.encode_text(tokens)
        return text_features.cpu().detach().numpy().tolist()[0]

    def compute_dino_image_embedding(self, image: ImageFile) -> list[float]:
        if self._dino_model is None:
            self.ensure_models(clip_enabled=False, dino_enabled=True)
        torch = self._import_torch()
        inputs = self._dino_processor(images=image.convert("RGB"), return_tensors="pt").to(self._device)
        with torch.no_grad():
            outputs = self._dino_model(**inputs)
            image_features = outputs.last_hidden_state[:, 0, :]
        return image_features.cpu().detach().numpy().tolist()[0]

    def clean_up_device_memory(self) -> None:
        if self._device == "mps":
            torch = self._import_torch()
            if hasattr(torch, "mps"):
                torch.mps.synchronize()
                torch.mps.empty_cache()

    def _load_clip_model(self) -> None:
        import clip

        # We need to go through this horrible monkey-patch inspired from https://stackoverflow.com/a/28052583/808618,
        # because the location of the CLIP tensor files causes issues as far as their SSL certificate is concerned
        save_create_default_https_context = ssl._create_default_https_context
        ssl._create_default_https_context = ssl._create_unverified_context
        model_name = EmbeddingsEngine.CLIP_MODEL_NAME
        try:
            logging.info(f"Loading the '{model_name}' model")
            self._clip_model, self._clip_preprocess = clip.load(
                name=model_name,
                device=self._device,
                jit=False,
                download_root=self._cache_directory_path
            )
            self._clip_model.float()
            self._clip_model.eval()
        finally:
            ssl._create_default_https_context = save_create_default_https_context

    def _load_dino_model(self) -> None:
        from transformers import AutoImageProcessor, AutoModel

        model_name = EmbeddingsEngine.DINO_MODEL_NAME
        logging.info(f"Loading the '{model_name}' model")
        self._dino_processor = AutoImageProcessor.from_pretrained(model_name, cache_dir=self._cache_directory_path)
        self._dino_model = AutoModel.from_pretrained(model_name, cache_dir=self._cache_directory_path).to(self._device)
        self._dino_model.eval()

    @staticmethod
    def _import_torch() -> Any:
        import torch
        return torch
