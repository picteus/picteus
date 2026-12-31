from __future__ import annotations

import asyncio
import math
import re
import time
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, Generic, List, Mapping, Optional, Sequence, Set, Tuple, TypeVar

from picteus_extension_sdk.api_helper.images_api_helper import ImagesApiHelper
from picteus_extension_sdk.api_helper.repositories_api_helper import RepositoriesApiHelper
from picteus_extension_sdk.errors import GenerationError
from picteus_extension_sdk.generated.generation_parameter_roles import GENERATION_PARAMETER_ROLES_SET, GenerationParameterRole
from picteus_extension_sdk.generated.sdk_models import ImageGenerationRequest
from picteus_extension_sdk.generated.view_kit import (
    PrimitiveModifiers,
    StringRepresentation,
    SurfaceVariant,
    TableColumnAlign,
    TableRow,
    TextIntensity,
    UiContainer,
    UiElement,
    boolean,
    dimensions,
    number_unbounded,
    string,
    surface,
    table,
    table_column,
    table_row
)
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


@dataclass
class RecipeUiExtraField:
    """Additional label/element row appended to a generated recipe UI table."""

    label: str
    element: UiElement


class GenerationApiHelper:
    """High-level async helper composing ImagesApiHelper and RepositoriesApiHelper for generation jobs."""

    _DEFAULT_POLL_INTERVAL_MILLISECONDS: int = 1_000
    _DEFAULT_MAXIMUM_POLL_INTERVAL_MILLISECONDS: int = 5_000
    _DEFAULT_POLL_TIMEOUT_MILLISECONDS: int = 300_000
    _POLL_BACKOFF_FACTOR: float = 1.5
    _POLLING_CANCELLED_MESSAGE: str = "Polling was cancelled"
    _DEFAULT_PROMPT_PARAMETER_NAME: str = "prompt"
    _DEFAULT_PROMPT_TITLE: str = "Prompt"
    _DEFAULT_REQUIRED_PROMPT_DESCRIPTION: str = "Describe the image to generate or edit."
    _DEFAULT_OPTIONAL_PROMPT_DESCRIPTION: str = "Optional textual prompt guiding the generation."

    def __init__(
            self,
            images_helper: ImagesApiHelper,
            repositories_helper: RepositoriesApiHelper
    ) -> None:
        self._images_helper: ImagesApiHelper = images_helper
        self._repositories_helper: RepositoriesApiHelper = repositories_helper

    @classmethod
    def order_parameter_properties(
            cls,
            properties: Mapping[str, Any],
            required: Sequence[str] = ()
    ) -> Tuple[Dict[str, Any], List[str]]:
        """Order schema properties so mandatory prompt-role inputs come first, followed by other required inputs, then optionals."""
        required_set: Set[str] = set(required)
        mandatory_prompt_entries: List[Tuple[str, Any]] = []
        other_required_entries: List[Tuple[str, Any]] = []
        optional_entries: List[Tuple[str, Any]] = []

        for property_key, property_schema in properties.items():
            if property_key in required_set:
                if cls._extract_parameter_role(property_schema) == GenerationParameterRole.PROMPT:
                    mandatory_prompt_entries.append((property_key, property_schema))
                else:
                    other_required_entries.append((property_key, property_schema))
            else:
                optional_entries.append((property_key, property_schema))

        ordered_required_entries: List[Tuple[str, Any]] = mandatory_prompt_entries + other_required_entries
        ordered_properties: Dict[str, Any] = dict(ordered_required_entries + optional_entries)
        ordered_required: List[str] = [property_key for property_key, _ in ordered_required_entries]
        return ordered_properties, ordered_required

    @classmethod
    def create_parameters_schema(
            cls,
            properties: Mapping[str, Any],
            required: Sequence[str] = ()
    ) -> Dict[str, Any]:
        ordered_properties, ordered_required = cls.order_parameter_properties(properties, required)
        return {
            "type": "object",
            "properties": ordered_properties,
            "required": ordered_required
        }

    @classmethod
    def with_prompt_parameter(
            cls,
            parameters: Optional[Mapping[str, Any]],
            *,
            required: bool,
            maximum_length: Optional[int] = None,
            parameter_name: Optional[str] = None,
            title: Optional[str] = None,
            description: Optional[str] = None
    ) -> Dict[str, Any]:
        resolved_name: str = parameter_name or cls._DEFAULT_PROMPT_PARAMETER_NAME
        raw_properties = parameters.get("properties") if isinstance(parameters, Mapping) else None
        existing_properties: Dict[str, Any] = dict(raw_properties) if isinstance(raw_properties, Mapping) else {}
        raw_required = parameters.get("required") if isinstance(parameters, Mapping) else None
        existing_required: List[str] = [str(key) for key in raw_required] if isinstance(raw_required, list) else []

        prompt_schema: Dict[str, Any] = {
            "type": "string",
            "title": title or cls._DEFAULT_PROMPT_TITLE,
            "description": description or (
                cls._DEFAULT_REQUIRED_PROMPT_DESCRIPTION if required else cls._DEFAULT_OPTIONAL_PROMPT_DESCRIPTION
            ),
            "semantics": {"role": GenerationParameterRole.PROMPT.value}
        }
        if required:
            prompt_schema["minLength"] = 1
        if maximum_length is not None:
            prompt_schema["maxLength"] = maximum_length

        merged_required: List[str] = (
            [resolved_name, *existing_required]
            if required and resolved_name not in existing_required
            else existing_required
        )
        merged_properties: Dict[str, Any] = {resolved_name: prompt_schema, **existing_properties}
        ordered_properties, ordered_required = cls.order_parameter_properties(merged_properties, merged_required)

        result: Dict[str, Any] = {"type": "object"}
        if isinstance(parameters, Mapping):
            result.update(parameters)
        result["properties"] = ordered_properties
        if len(ordered_required) > 0:
            result["required"] = ordered_required
        return result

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

    def get_prompt(self, request: ImageGenerationRequest) -> Optional[str]:
        """Returns the primary non-empty Prompt-role parameter value from the request, if any."""
        schema_properties = self._get_parameter_schema_properties(request)
        if schema_properties is None:
            return None
        parameters: Mapping[str, Any] = request.get("parameters") or {}
        for key, property_schema in schema_properties.items():
            if self._extract_parameter_role(property_schema) == GenerationParameterRole.PROMPT:
                value = parameters.get(key)
                return value if isinstance(value, str) and len(value) > 0 else None
        return None

    def get_aspect_ratio(self, request: ImageGenerationRequest) -> Optional[float]:
        """Derives a 4-decimal numeric aspect ratio from AspectRatio, Dimensions, or Width/Height semantic parameters."""
        schema_properties = self._get_parameter_schema_properties(request)
        if schema_properties is None:
            return None
        parameters: Mapping[str, Any] = request.get("parameters") or {}

        aspect_ratio_from_role: Optional[float] = None
        aspect_ratio_from_dimensions: Optional[float] = None
        width: Optional[float] = None
        height: Optional[float] = None

        for key, property_schema in schema_properties.items():
            role = self._extract_parameter_role(property_schema)
            if role is None:
                continue
            value = parameters.get(key)
            if role == GenerationParameterRole.ASPECT_RATIO and aspect_ratio_from_role is None:
                aspect_ratio_from_role = self._parse_aspect_ratio_value(value)
            elif role == GenerationParameterRole.DIMENSIONS and aspect_ratio_from_dimensions is None:
                aspect_ratio_from_dimensions = self._parse_aspect_ratio_value(value)
            elif role == GenerationParameterRole.WIDTH and width is None:
                width = self._read_positive_finite_number(value)
            elif role == GenerationParameterRole.HEIGHT and height is None:
                height = self._read_positive_finite_number(value)

        if aspect_ratio_from_role is not None:
            return aspect_ratio_from_role
        if aspect_ratio_from_dimensions is not None:
            return aspect_ratio_from_dimensions
        if width is not None and height is not None:
            return self._compute_numeric_ratio(width, height)
        return None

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

        primary_prompt: Optional[str] = self.get_prompt(request)
        should_use_instructions: bool = (
                should_use_instructions_prompt
                or extra_instructions is not None
                or primary_prompt is None
        )

        if should_use_instructions:
            instructions: Dict[str, Any] = {}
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
                TextualPrompt(kind=PromptKind.TEXTUAL, text=primary_prompt)
            )

        resolved_aspect_ratio: Optional[float] = (
            aspect_ratio if aspect_ratio is not None else self.get_aspect_ratio(request)
        )

        return GenerationRecipe(
            schemaVersion=int(GenerationRecipeVersion.NUMBER_2),
            software=Software.PICTEUS.value,
            modelTags=list(model_tags),
            id=id if id is not None else request.get("jobId"),
            url=url,
            author=author,
            inceptionDate=inception_date if inception_date is not None else int(time.time() * 1000),
            aspectRatio=resolved_aspect_ratio,
            inputAssets=input_asset_ids if len(input_asset_ids) > 0 else None,
            prompt=prompt
        )

    _DIMENSIONS_PATTERN = re.compile(r"^([1-9]\d*)\s*[x×]\s*([1-9]\d*)$", re.IGNORECASE)
    _TWO_PART_RATIO_PATTERNS: Tuple[re.Pattern[str], ...] = (
        re.compile(r"^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$"),
        _DIMENSIONS_PATTERN,
        re.compile(r"^(?:[a-z][a-z0-9]*_)+([1-9]\d*)_([1-9]\d*)$", re.IGNORECASE)
    )
    _NAMED_SQUARE_RATIO_PATTERN = re.compile(r"^square(?:_hd)?$", re.IGNORECASE)
    _POSITIVE_DECIMAL_PATTERN = re.compile(r"^\d+(?:\.\d+)?$")
    _ASPECT_RATIO_DECIMAL_PLACES: int = 4
    _LABEL_COLUMN_MODIFIERS = PrimitiveModifiers(intensity=TextIntensity.low)

    def build_recipe_ui(
            self,
            request: ImageGenerationRequest,
            *,
            excluded_parameter_keys: Optional[Sequence[str]] = None,
            parameter_overrides: Optional[Mapping[str, Optional[UiElement]]] = None,
            extra_fields: Optional[Sequence[RecipeUiExtraField]] = None,
            output_format: Optional[str] = None,
            should_include_output_count: bool = False
    ) -> UiContainer:
        """Builds a ViewKit UiContainer for a generation recipe using the model's parameter schema and semantics."""
        prompt_elements: List[UiElement] = []
        rows: List[TableRow] = []
        excluded_keys: Set[str] = set(excluded_parameter_keys) if excluded_parameter_keys is not None else set()
        schema_properties = self._get_parameter_schema_properties(request)
        parameters: Mapping[str, Any] = request.get("parameters") or {}
        ordered_keys = self._compute_ordered_parameter_keys(schema_properties, parameters)
        has_output_format_row = False

        for key in ordered_keys:
            if key in excluded_keys:
                continue

            property_schema = schema_properties.get(key) if schema_properties is not None else None
            label = self._resolve_parameter_label(key, property_schema)
            semantic_role = self._extract_parameter_role(property_schema)

            if parameter_overrides is not None and key in parameter_overrides:
                override_element = parameter_overrides[key]
                if override_element is not None:
                    rows.append(self._create_recipe_ui_row(label, override_element))
                    if semantic_role == GenerationParameterRole.OUTPUT_FORMAT:
                        has_output_format_row = True
                continue

            value = parameters.get(key)
            if semantic_role == GenerationParameterRole.PROMPT:
                if isinstance(value, str) and len(value) > 0:
                    prompt_elements.append(
                        surface(
                            elements=[
                                string(
                                    value=value,
                                    representation=StringRepresentation.multiline,
                                    modifiers=PrimitiveModifiers(copyable=True),
                                    role=GenerationParameterRole.PROMPT
                                )
                            ],
                            title=label,
                            variant=SurfaceVariant.plain
                        )
                    )
                continue

            element = self._build_parameter_ui_element(value, semantic_role)
            if element is not None:
                rows.append(self._create_recipe_ui_row(label, element))
                if semantic_role == GenerationParameterRole.OUTPUT_FORMAT:
                    has_output_format_row = True

        resolved_output_format = output_format if output_format is not None else request.get("outputFormat")
        resolved_output_format_value = self._enum_value(resolved_output_format)
        if not has_output_format_row and isinstance(resolved_output_format_value, str) and len(resolved_output_format_value.strip()) > 0:
            rows.append(
                self._create_recipe_ui_row(
                    "Output format",
                    string(value=resolved_output_format_value.strip().upper(), role=GenerationParameterRole.OUTPUT_FORMAT)
                )
            )

        output_count = request.get("outputCount")
        if should_include_output_count and isinstance(output_count, int) and output_count > 1:
            rows.append(self._create_recipe_ui_row("Output count", number_unbounded(value=float(output_count))))

        if extra_fields is not None:
            for extra_field in extra_fields:
                rows.append(self._create_recipe_ui_row(extra_field.label, extra_field.element))

        elements: List[UiElement] = list(prompt_elements)
        if len(rows) > 0:
            elements.append(
                surface(
                    elements=[
                        table(
                            rows=rows,
                            is_striped=True,
                            columns=[
                                table_column(),
                                table_column(align=TableColumnAlign.right)
                            ]
                        )
                    ],
                    title="Parameters",
                    variant=SurfaceVariant.outlined
                )
            )
        return UiContainer(elements=elements)

    @classmethod
    def _create_recipe_ui_row(cls, label: str, value_element: UiElement) -> TableRow:
        return table_row([string(value=label, modifiers=cls._LABEL_COLUMN_MODIFIERS), value_element])

    @staticmethod
    def _get_parameter_schema_properties(request: ImageGenerationRequest) -> Optional[Mapping[str, Mapping[str, Any]]]:
        ai_model = request.get("aiModel")
        specifications = GenerationApiHelper._read_field(ai_model, "specifications")
        image_generation = GenerationApiHelper._read_field(specifications, "imageGeneration", "image_generation")
        parameters_schema = GenerationApiHelper._read_field(image_generation, "parameters")
        if not isinstance(parameters_schema, dict):
            return None
        raw_properties = parameters_schema.get("properties")
        return raw_properties if isinstance(raw_properties, dict) else None

    @staticmethod
    def _compute_ordered_parameter_keys(
            schema_properties: Optional[Mapping[str, Mapping[str, Any]]],
            parameters: Mapping[str, Any]
    ) -> List[str]:
        ordered_keys: List[str] = []
        seen_keys: Set[str] = set()
        if schema_properties is not None:
            for key in schema_properties.keys():
                seen_keys.add(key)
                ordered_keys.append(key)
        for key in parameters.keys():
            if key not in seen_keys:
                ordered_keys.append(key)
        return ordered_keys

    @staticmethod
    def _resolve_parameter_label(key: str, property_schema: Optional[Mapping[str, Any]]) -> str:
        if isinstance(property_schema, dict):
            title = property_schema.get("title")
            if isinstance(title, str) and len(title.strip()) > 0:
                return title.strip()
        spaced = re.sub(r"[_-]+", " ", re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", key)).strip()
        return f"{spaced[0].upper()}{spaced[1:]}" if len(spaced) > 0 else key

    @staticmethod
    def _read_positive_finite_number(value: Any) -> Optional[float]:
        if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value > 0:
            return float(value)
        return None

    @classmethod
    def _compute_numeric_ratio(cls, width: float, height: float) -> Optional[float]:
        if not math.isfinite(width) or not math.isfinite(height) or width <= 0 or height <= 0:
            return None
        return round(width / height, cls._ASPECT_RATIO_DECIMAL_PLACES)

    @classmethod
    def _parse_aspect_ratio_value(cls, raw_value: Any) -> Optional[float]:
        if isinstance(raw_value, (int, float)) and not isinstance(raw_value, bool):
            return cls._compute_numeric_ratio(float(raw_value), 1.0)
        if not isinstance(raw_value, str):
            return None

        trimmed_value: str = raw_value.strip()
        if len(trimmed_value) == 0:
            return None

        for pattern in cls._TWO_PART_RATIO_PATTERNS:
            match = pattern.match(trimmed_value)
            if match is not None:
                return cls._compute_numeric_ratio(float(match.group(1)), float(match.group(2)))

        if cls._NAMED_SQUARE_RATIO_PATTERN.match(trimmed_value) is not None:
            return 1.0

        if cls._POSITIVE_DECIMAL_PATTERN.match(trimmed_value) is not None:
            return cls._compute_numeric_ratio(float(trimmed_value), 1.0)

        return None

    @classmethod
    def _extract_parameter_role(cls, property_schema: Optional[Mapping[str, Any]]) -> Optional[GenerationParameterRole]:
        if not isinstance(property_schema, dict):
            return None
        raw_semantics = property_schema.get("semantics")
        if not isinstance(raw_semantics, dict):
            return None
        raw_role = raw_semantics.get("role")
        if isinstance(raw_role, str) and raw_role in GENERATION_PARAMETER_ROLES_SET:
            return GenerationParameterRole(raw_role)
        return None

    @classmethod
    def _build_parameter_ui_element(cls, value: Any, role: Optional[GenerationParameterRole]) -> Optional[UiElement]:
        if isinstance(value, bool):
            return boolean(value=value, role=role)
        if isinstance(value, str):
            trimmed_value = value.strip()
            if len(trimmed_value) == 0:
                return None
            if role == GenerationParameterRole.NEGATIVE_PROMPT:
                return string(
                    value=value,
                    representation=StringRepresentation.multiline,
                    modifiers=PrimitiveModifiers(copyable=True),
                    role=role
                )
            if role == GenerationParameterRole.DIMENSIONS:
                match = cls._DIMENSIONS_PATTERN.match(trimmed_value)
                if match is not None:
                    return dimensions(width=int(match.group(1)), height=int(match.group(2)), role=role)
            if role == GenerationParameterRole.OUTPUT_FORMAT:
                return string(value=trimmed_value.upper(), role=role)
            return string(value=value, role=role)
        if isinstance(value, (int, float)) and math.isfinite(value):
            if role in (GenerationParameterRole.WIDTH, GenerationParameterRole.HEIGHT):
                return number_unbounded(value=float(value), unit="px", role=role)
            if role == GenerationParameterRole.SEED:
                return number_unbounded(value=float(value), modifiers=PrimitiveModifiers(copyable=True), role=role)
            return number_unbounded(value=float(value), role=role)
        return None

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
    "PollCheckResult",
    "RecipeUiExtraField"
]
