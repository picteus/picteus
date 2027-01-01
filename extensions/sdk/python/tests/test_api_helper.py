from __future__ import annotations

import asyncio
import base64
import json
import unittest
from typing import Any, Dict, List

from picteus_extension_sdk.api_helper import GenerationApiHelper, PollCheckResult
from picteus_extension_sdk.errors import GenerationError
from picteus_extension_sdk.generated.generation_parameter_roles import GenerationParameterRole
from picteus_extension_sdk.generated.view_kit import UiContainer
from picteus_ws_client import (
    AssetKind,
    GenerationErrorCode,
    GenerationInputSlotRole,
    GenerationRecipe,
    GenerationRecipePrompt,
    GenerationRecipeVersion,
    ImageEmbedding,
    ImageFeature,
    ImageFeatureFormat,
    ImageFeatureType,
    ImageFeatureValue,
    ImageFormat,
    ImageMetadata,
    ImageResizeRender,
    Information,
    PromptKind,
    Software,
    FileNameCollisionStrategy,
    TextualPrompt
)
from tests.test_helpers import (
    CUSTOM_HEIGHT,
    CUSTOM_WIDTH,
    DEFAULT_EDGE_SIZE,
    EXTENSION_DISPLAY_NAME,
    EXTENSION_IDENTIFIER,
    EXTENSION_REPOSITORY_IDENTIFIER,
    FALLBACK_REPOSITORY_IDENTIFIER,
    GENERATED_IMAGE_IDENTIFIER,
    IMAGE_IDENTIFIER,
    JOB_IDENTIFIER,
    MASK_IMAGE_IDENTIFIER,
    MODEL_TAGS,
    MODEL_TECHNICAL_IDENTIFIER,
    PROVIDER_JOB_IDENTIFIER,
    REPOSITORY_IDENTIFIER,
    SAMPLE_IMAGE_BASENAME,
    SAMPLE_IMAGE_BYTES,
    SAMPLE_INCEPTION_DATE,
    SAMPLE_POLL_INTERVAL_MILLISECONDS,
    SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
    SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS,
    SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS,
    SAMPLE_POLL_TIMEOUT_MILLISECONDS,
    SAMPLE_PROMPT,
    SAMPLE_RELATIVE_DIRECTORY,
    SAMPLE_SEED,
    SAMPLE_STEP_COUNT,
    SECOND_IMAGE_IDENTIFIER,
    SECOND_MODEL_TECHNICAL_IDENTIFIER,
    TARGET_REPOSITORY_IDENTIFIER,
    create_mock_api_helper_context,
    create_sample_ai_model,
    create_sample_generation_request,
    create_sample_image,
    create_sample_repository
)


class ImagesApiHelperTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_download_bytes_and_base64_mime_resolution(self) -> None:
        context = create_mock_api_helper_context()

        requested_format = ImageFormat.JPEG
        bytes_with_edge = await context.helper.images.download_bytes(
            IMAGE_IDENTIFIER,
            edge=DEFAULT_EDGE_SIZE,
            format=requested_format
        )
        self.assertEqual(bytes_with_edge, SAMPLE_IMAGE_BYTES)
        context.image_api.image_download.assert_called_with(
            id=IMAGE_IDENTIFIER,
            format=requested_format,
            width=DEFAULT_EDGE_SIZE,
            height=DEFAULT_EDGE_SIZE,
            resize_render=ImageResizeRender.OUTBOX,
            strip_metadata=True
        )

        bytes_without_edge = await context.helper.images.download_bytes(
            IMAGE_IDENTIFIER,
            width=CUSTOM_WIDTH,
            height=CUSTOM_HEIGHT
        )
        self.assertEqual(bytes_without_edge, SAMPLE_IMAGE_BYTES)
        context.image_api.image_download.assert_called_with(
            id=IMAGE_IDENTIFIER,
            format=None,
            width=CUSTOM_WIDTH,
            height=CUSTOM_HEIGHT,
            resize_render=None,
            strip_metadata=None
        )

        downloaded_webp = await context.helper.images.download_base64(IMAGE_IDENTIFIER, format=ImageFormat.WEBP)
        self.assertEqual(downloaded_webp.mimeType, "image/webp")
        self.assertEqual(downloaded_webp.base64, base64.b64encode(SAMPLE_IMAGE_BYTES).decode("ascii"))

        downloaded_fallback = await context.helper.images.download_base64(IMAGE_IDENTIFIER)
        self.assertEqual(downloaded_fallback.mimeType, "application/octet-stream")

    async def test_tags_captions_recipes_embeddings_and_metadata(self) -> None:
        context = create_mock_api_helper_context()

        first_tag = "nature"
        second_tag = "sunset"
        ensured_tag = "tag-a"
        await context.helper.images.set_tags(IMAGE_IDENTIFIER, [first_tag, second_tag, first_tag])
        await context.helper.images.ensure_tags(IMAGE_IDENTIFIER, [])
        await context.helper.images.ensure_tags(IMAGE_IDENTIFIER, [ensured_tag, ensured_tag])
        await context.helper.images.set_self_tag(IMAGE_IDENTIFIER, True)
        await context.helper.images.set_self_tag(IMAGE_IDENTIFIER, False)

        self.assertEqual(context.image_api.image_set_tags.call_count, 3)
        self.assertEqual(context.image_api.image_set_tags.call_args_list[0].kwargs["request_body"], [first_tag, second_tag])
        self.assertEqual(context.image_api.image_set_tags.call_args_list[1].kwargs["request_body"], [EXTENSION_IDENTIFIER])
        self.assertEqual(context.image_api.image_set_tags.call_args_list[2].kwargs["request_body"], [])
        context.image_api.image_ensure_tags.assert_called_once_with(
            id=IMAGE_IDENTIFIER,
            extension_id=EXTENSION_IDENTIFIER,
            request_body=[ensured_tag]
        )

        await context.helper.images.ensure_features(IMAGE_IDENTIFIER, [])
        await context.helper.images.set_captions(
            IMAGE_IDENTIFIER,
            [
                {"modelTechnicalId": MODEL_TECHNICAL_IDENTIFIER, "value": "A sunset"},
                {"modelTechnicalId": SECOND_MODEL_TECHNICAL_IDENTIFIER, "value": ""}
            ]
        )
        await context.helper.images.ensure_captions(
            IMAGE_IDENTIFIER,
            [{"modelTechnicalId": MODEL_TECHNICAL_IDENTIFIER, "value": ""}]
        )

        sample_recipe = GenerationRecipe(
            schemaVersion=int(GenerationRecipeVersion.NUMBER_2),
            software=Software.PICTEUS.value,
            modelTags=MODEL_TAGS,
            id=JOB_IDENTIFIER,
            inceptionDate=SAMPLE_INCEPTION_DATE,
            prompt=GenerationRecipePrompt(TextualPrompt(kind=PromptKind.TEXTUAL, text=SAMPLE_PROMPT))
        )
        await context.helper.images.set_recipe(IMAGE_IDENTIFIER, sample_recipe, ui_container=UiContainer(elements=[]))
        await context.helper.images.ensure_recipe(
            IMAGE_IDENTIFIER,
            sample_recipe,
            extra_features=[
                ImageFeature(
                    type=ImageFeatureType.IDENTITY,
                    format=ImageFeatureFormat.STRING,
                    name="trace",
                    value=ImageFeatureValue("abc")
                )
            ]
        )

        await context.helper.images.ensure_embeddings(IMAGE_IDENTIFIER, [])
        await context.helper.images.ensure_embeddings(
            IMAGE_IDENTIFIER,
            [ImageEmbedding(id="clip-1", name="clip", values=[0.1, 0.2])]
        )

        caption_features = context.image_api.image_set_features.call_args_list[0].kwargs["image_feature"]
        self.assertEqual(len(caption_features), 1)
        self.assertEqual(caption_features[0].name, MODEL_TECHNICAL_IDENTIFIER)

        set_recipe_features = context.image_api.image_set_features.call_args_list[1].kwargs["image_feature"]
        self.assertEqual([feature.format for feature in set_recipe_features], [ImageFeatureFormat.JSON, ImageFeatureFormat.UI])

        ensure_recipe_features = context.image_api.image_ensure_features.call_args_list[0].kwargs["image_feature"]
        self.assertEqual([feature.type for feature in ensure_recipe_features], [ImageFeatureType.RECIPE, ImageFeatureType.IDENTITY])
        context.image_api.image_ensure_embeddings.assert_called_once()

        parsed_metadata = await context.helper.images.get_metadata_json(IMAGE_IDENTIFIER)
        self.assertEqual(parsed_metadata, {"software": "Picteus", "seed": SAMPLE_SEED})

        context.image_api.image_get_metadata.return_value = ImageMetadata(all=None)
        self.assertIsNone(await context.helper.images.get_metadata_json(IMAGE_IDENTIFIER))

        context.image_api.image_get_metadata.return_value = ImageMetadata(all="{invalid-json")
        with self.assertRaises(json.JSONDecodeError):
            await context.helper.images.get_metadata_json(IMAGE_IDENTIFIER)


class RepositoriesApiHelperTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_ensure_extension_repository_caching(self) -> None:
        context = create_mock_api_helper_context()

        first_repository = await context.helper.repositories.ensure_extension_repository()
        cached_repository = await context.helper.repositories.ensure_extension_repository()
        self.assertEqual(first_repository.id, EXTENSION_REPOSITORY_IDENTIFIER)
        self.assertIs(cached_repository, first_repository)
        context.repository_api.repository_ensure.assert_called_once_with(
            extension_id=EXTENSION_IDENTIFIER,
            name=EXTENSION_DISPLAY_NAME,
            comment=f"The {EXTENSION_DISPLAY_NAME} repository"
        )

        custom_name = "Custom Name"
        custom_comment = "Custom comment"
        await context.helper.repositories.ensure_extension_repository(
            name=custom_name,
            comment=custom_comment,
            should_force_refresh=True
        )
        self.assertEqual(context.repository_api.repository_ensure.call_count, 2)
        context.repository_api.repository_ensure.assert_called_with(
            extension_id=EXTENSION_IDENTIFIER,
            name=custom_name,
            comment=custom_comment
        )

    async def test_resolve_source_image_location_variants(self) -> None:
        context = create_mock_api_helper_context()

        nested_location = await context.helper.repositories.resolve_source_image_location(IMAGE_IDENTIFIER)
        self.assertEqual(nested_location.repositoryId, REPOSITORY_IDENTIFIER)
        self.assertEqual(nested_location.relativeDirectoryPath, SAMPLE_RELATIVE_DIRECTORY)
        self.assertEqual(nested_location.nameWithoutExtension, SAMPLE_IMAGE_BASENAME)

        root_basename = "root-photo"
        root_filename = f"{root_basename}.jpeg"
        root_location = await context.helper.repositories.resolve_source_image_location(
            create_sample_image(url=f"file:///photos/{root_filename}", name=root_filename)
        )
        self.assertIsNone(root_location.relativeDirectoryPath)
        self.assertEqual(root_location.nameWithoutExtension, root_basename)

        windows_directory = "2026/winter"
        context.repository_api.repository_get.return_value = create_sample_repository(url="C:\\photos\\")
        windows_location = await context.helper.repositories.resolve_source_image_location(
            create_sample_image(url=f"C:\\photos\\{windows_directory.replace('/', chr(92))}\\snow.png", name="snow.png")
        )
        self.assertEqual(windows_location.relativeDirectoryPath, windows_directory)

        outside_location = await context.helper.repositories.resolve_source_image_location(
            create_sample_image(url="file:///other-drive/snow.png", name="snow.png")
        )
        self.assertIsNone(outside_location.relativeDirectoryPath)

    async def test_store_image_with_recipe_identity_custom_metadata_and_minimal(self) -> None:
        context = create_mock_api_helper_context()
        recipe = GenerationRecipe(
            schemaVersion=int(GenerationRecipeVersion.NUMBER_2),
            software=Software.PICTEUS.value,
            modelTags=MODEL_TAGS,
            id=JOB_IDENTIFIER,
            inceptionDate=SAMPLE_INCEPTION_DATE,
            prompt=GenerationRecipePrompt(TextualPrompt(kind=PromptKind.TEXTUAL, text=SAMPLE_PROMPT))
        )

        extra_tag = "ai-generated"
        extra_feature_name = "note"
        stored_bytes = b"\x09\x08\x07"
        stored_image = await context.helper.repositories.store_image(
            repository_id=REPOSITORY_IDENTIFIER,
            bytes_data=bytearray(stored_bytes),
            name_without_extension="generated-sunset",
            relative_directory_path=SAMPLE_RELATIVE_DIRECTORY,
            collision_strategy=FileNameCollisionStrategy.FAIL,
            parent_id=IMAGE_IDENTIFIER,
            generation_request=create_sample_generation_request(inputSlots=[]),
            provider_job_id=PROVIDER_JOB_IDENTIFIER,
            recipe=recipe,
            with_self_tag=True,
            tags=[extra_tag],
            ui_container=UiContainer(elements=[]),
            extra_features=[
                ImageFeature(
                    type=ImageFeatureType.CAPTION,
                    format=ImageFeatureFormat.STRING,
                    name=extra_feature_name,
                    value=ImageFeatureValue("sample")
                )
            ]
        )

        self.assertEqual(stored_image.id, GENERATED_IMAGE_IDENTIFIER)
        store_kwargs = context.repository_api.repository_store_image.call_args.kwargs
        self.assertEqual(store_kwargs["body"], stored_bytes)
        self.assertEqual(store_kwargs["relative_directory_path"], SAMPLE_RELATIVE_DIRECTORY)
        self.assertEqual(store_kwargs["collision_strategy"], FileNameCollisionStrategy.FAIL)
        parsed_metadata = json.loads(store_kwargs["application_metadata"])
        self.assertEqual(parsed_metadata["items"][0]["extensionId"], EXTENSION_IDENTIFIER)
        self.assertEqual(parsed_metadata["items"][0]["value"]["id"], JOB_IDENTIFIER)

        context.image_api.image_ensure_tags.assert_called_once_with(
            id=GENERATED_IMAGE_IDENTIFIER,
            extension_id=EXTENSION_IDENTIFIER,
            request_body=[EXTENSION_IDENTIFIER, extra_tag]
        )
        written_features: List[ImageFeature] = context.image_api.image_ensure_features.call_args.kwargs["image_feature"]
        self.assertEqual(
            [(feature.type, feature.format, feature.name) for feature in written_features],
            [
                (ImageFeatureType.RECIPE, ImageFeatureFormat.JSON, None),
                (ImageFeatureType.RECIPE, ImageFeatureFormat.UI, None),
                (ImageFeatureType.IDENTITY, ImageFeatureFormat.STRING, "jobId"),
                (ImageFeatureType.IDENTITY, ImageFeatureFormat.STRING, "providerJobId"),
                (ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, extra_feature_name)
            ]
        )
        self.assertEqual(written_features[2].value.actual_instance, JOB_IDENTIFIER)
        self.assertEqual(written_features[3].value.actual_instance, PROVIDER_JOB_IDENTIFIER)

        # Stores without recipe but with provider_job_id and custom application_metadata_value
        context.repository_api.repository_store_image.reset_mock()
        context.image_api.image_ensure_features.reset_mock()
        context.image_api.image_ensure_tags.reset_mock()

        custom_metadata_payload = {"customFlag": True}
        await context.helper.repositories.store_image(
            repository_id=REPOSITORY_IDENTIFIER,
            bytes_data=b"\x01\x02",
            provider_job_id=PROVIDER_JOB_IDENTIFIER,
            application_metadata_value=custom_metadata_payload
        )
        custom_metadata = json.loads(context.repository_api.repository_store_image.call_args.kwargs["application_metadata"])
        self.assertEqual(custom_metadata["items"][0]["value"], custom_metadata_payload)
        identity_only_features = context.image_api.image_ensure_features.call_args.kwargs["image_feature"]
        self.assertEqual(len(identity_only_features), 1)
        self.assertEqual(identity_only_features[0].name, "providerJobId")
        context.image_api.image_ensure_tags.assert_not_called()

        # Stores minimal image without recipe or identity features
        context.repository_api.repository_store_image.reset_mock()
        context.image_api.image_ensure_features.reset_mock()
        await context.helper.repositories.store_image(
            repository_id=REPOSITORY_IDENTIFIER,
            bytes_data=b"\x03\x04"
        )
        self.assertIsNone(context.repository_api.repository_store_image.call_args.kwargs["application_metadata"])
        context.image_api.image_ensure_features.assert_not_called()

    async def test_store_image_embeds_generation_provenance_from_generation_request(self) -> None:
        context = create_mock_api_helper_context()
        source_asset_id = "11111111-1111-4111-8111-111111111111"
        request_with_slots = create_sample_generation_request(
            inputSlots=[
                {"slotId": "source", "assets": [{"kind": AssetKind.IMAGE.value, "id": source_asset_id}]},
                {"slotId": "reference", "assets": []}
            ]
        )
        recipe = context.helper.generation.build_recipe(
            request_with_slots,
            model_tags=MODEL_TAGS,
            inception_date=SAMPLE_INCEPTION_DATE
        )

        await context.helper.repositories.store_image(
            repository_id=REPOSITORY_IDENTIFIER,
            bytes_data=b"\x01\x02\x03",
            generation_request=request_with_slots,
            recipe=recipe
        )

        parsed_metadata = json.loads(context.repository_api.repository_store_image.call_args.kwargs["application_metadata"])
        self.assertEqual(
            parsed_metadata["items"][0]["generation"],
            {
                "aiModelTechnicalId": MODEL_TECHNICAL_IDENTIFIER,
                "inputSlots": [{"slotId": "source", "assets": [{"kind": AssetKind.IMAGE.value, "id": source_asset_id}]}]
            }
        )
        written_features: List[ImageFeature] = context.image_api.image_ensure_features.call_args.kwargs["image_feature"]
        self.assertTrue(
            any(
                feature.type == ImageFeatureType.IDENTITY
                and feature.name == "jobId"
                and feature.value.actual_instance == JOB_IDENTIFIER
                for feature in written_features
            )
        )

        # Omits inputSlots when generation_request has no populated slots
        context.repository_api.repository_store_image.reset_mock()
        request_without_slots = create_sample_generation_request(inputSlots=[])
        await context.helper.repositories.store_image(
            repository_id=REPOSITORY_IDENTIFIER,
            bytes_data=b"\x04\x05",
            generation_request=request_without_slots,
            recipe=recipe
        )
        metadata_without_slots = json.loads(
            context.repository_api.repository_store_image.call_args.kwargs["application_metadata"]
        )
        self.assertEqual(
            metadata_without_slots["items"][0]["generation"],
            {"aiModelTechnicalId": MODEL_TECHNICAL_IDENTIFIER}
        )


class ExtensionApiHelperTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_reports_empty_diagnostics_and_ai_models_declaration(self) -> None:
        context = create_mock_api_helper_context()

        ready_message = "Ready"
        await context.helper.extension.set_report([], ready_message)
        await context.helper.extension.set_report([], Information(content="Detailed info"))
        await context.helper.extension.set_report([])
        await context.helper.extension.add_diagnostics([])

        self.assertEqual(context.extension_api.extension_set_report.call_count, 3)
        self.assertEqual(context.extension_api.extension_set_report.call_args_list[0].kwargs["report"].information.content, ready_message)
        self.assertIsNone(context.extension_api.extension_set_report.call_args_list[2].kwargs["report"].information)
        context.extension_api.extension_add_diagnostics.assert_not_called()

        context.extension_api.reset_mock()
        sample_models = [create_sample_ai_model()]
        stored_models = await context.helper.extension.set_ai_models(sample_models)
        self.assertEqual(len(stored_models), 1)
        context.extension_api.extension_delete_diagnostics.assert_not_called()


class GenerationApiHelperTestCase(unittest.IsolatedAsyncioTestCase):
    async def test_slots_primary_source_target_repository_and_slot_downloads(self) -> None:
        context = create_mock_api_helper_context()
        request = create_sample_generation_request(
            inputSlots=[
                {
                    "slotId": "source",
                    "assets": [
                        {"kind": AssetKind.IMAGE.value, "id": IMAGE_IDENTIFIER},
                        {"kind": "video", "id": "ignored-video-asset"}
                    ]
                },
                {"slotId": "reference", "assets": [{"kind": AssetKind.IMAGE.value, "id": SECOND_IMAGE_IDENTIFIER}]},
                {"slotId": "mask", "assets": [{"kind": AssetKind.IMAGE.value, "id": MASK_IMAGE_IDENTIFIER}]}
            ]
        )

        self.assertEqual(context.helper.generation.get_slot_image_ids(request, GenerationInputSlotRole.SOURCE), [IMAGE_IDENTIFIER])
        self.assertEqual(context.helper.generation.get_slot_image_ids(request, GenerationInputSlotRole.REFERENCE), [SECOND_IMAGE_IDENTIFIER])
        self.assertEqual(context.helper.generation.get_slot_image_ids(request, GenerationInputSlotRole.MASK), [MASK_IMAGE_IDENTIFIER])
        self.assertEqual(context.helper.generation.get_slot_image_ids(request, GenerationInputSlotRole.STYLE), [])
        self.assertEqual(context.helper.generation.get_primary_source_image_id(request), IMAGE_IDENTIFIER)

        reference_only_request = create_sample_generation_request(
            inputSlots=[
                {"slotId": "mask", "assets": [{"kind": AssetKind.IMAGE.value, "id": MASK_IMAGE_IDENTIFIER}]},
                {"slotId": "reference", "assets": [{"kind": AssetKind.IMAGE.value, "id": SECOND_IMAGE_IDENTIFIER}]}
            ]
        )
        self.assertEqual(context.helper.generation.get_primary_source_image_id(reference_only_request), SECOND_IMAGE_IDENTIFIER)

        mask_only_request = create_sample_generation_request(
            inputSlots=[{"slotId": "mask", "assets": [{"kind": AssetKind.IMAGE.value, "id": MASK_IMAGE_IDENTIFIER}]}]
        )
        self.assertIsNone(context.helper.generation.get_primary_source_image_id(mask_only_request))

        self.assertEqual(
            await context.helper.generation.resolve_target_repository_id(
                create_sample_generation_request(targetRepositoryId=TARGET_REPOSITORY_IDENTIFIER)
            ),
            TARGET_REPOSITORY_IDENTIFIER
        )
        self.assertEqual(
            await context.helper.generation.resolve_target_repository_id(request, should_prefer_source_repository=True),
            REPOSITORY_IDENTIFIER
        )
        self.assertEqual(
            await context.helper.generation.resolve_target_repository_id(request, fallback_repository_id=FALLBACK_REPOSITORY_IDENTIFIER),
            FALLBACK_REPOSITORY_IDENTIFIER
        )
        self.assertEqual(
            await context.helper.generation.resolve_target_repository_id(request),
            EXTENSION_REPOSITORY_IDENTIFIER
        )

        downloaded = await context.helper.generation.download_slot_images(
            request,
            GenerationInputSlotRole.SOURCE,
            format=ImageFormat.PNG
        )
        self.assertEqual(len(downloaded), 1)
        self.assertEqual(downloaded[0].image_id, IMAGE_IDENTIFIER)
        self.assertEqual(downloaded[0].bytes_data, SAMPLE_IMAGE_BYTES)

    def test_build_recipe_textual_instructions_and_deduplication(self) -> None:
        context = create_mock_api_helper_context()
        request_with_duplicate_assets = create_sample_generation_request(
            inputSlots=[
                {"slotId": "source", "assets": [{"kind": AssetKind.IMAGE.value, "id": IMAGE_IDENTIFIER}]},
                {
                    "slotId": "reference",
                    "assets": [
                        {"kind": AssetKind.IMAGE.value, "id": IMAGE_IDENTIFIER},
                        {"kind": AssetKind.IMAGE.value, "id": SECOND_IMAGE_IDENTIFIER}
                    ]
                }
            ]
        )

        textual_recipe = context.helper.generation.build_recipe(
            request_with_duplicate_assets,
            model_tags=MODEL_TAGS,
            inception_date=SAMPLE_INCEPTION_DATE
        )
        self.assertEqual(textual_recipe.schema_version, int(GenerationRecipeVersion.NUMBER_2))
        self.assertEqual(textual_recipe.software, Software.PICTEUS.value)
        self.assertEqual(textual_recipe.id, JOB_IDENTIFIER)
        self.assertEqual(textual_recipe.inception_date, SAMPLE_INCEPTION_DATE)
        self.assertEqual(textual_recipe.input_assets, [IMAGE_IDENTIFIER, SECOND_IMAGE_IDENTIFIER])
        self.assertEqual(textual_recipe.prompt.actual_instance.kind, PromptKind.TEXTUAL)
        self.assertEqual(textual_recipe.prompt.actual_instance.text, SAMPLE_PROMPT)

        extra_instructions = {"quality": "high"}
        forced_instructions_recipe = context.helper.generation.build_recipe(
            request_with_duplicate_assets,
            model_tags=MODEL_TAGS,
            should_use_instructions_prompt=True,
            extra_instructions=extra_instructions
        )
        self.assertIsInstance(forced_instructions_recipe.inception_date, int)
        self.assertEqual(forced_instructions_recipe.prompt.actual_instance.kind, PromptKind.INSTRUCTIONS)
        self.assertEqual(
            forced_instructions_recipe.prompt.actual_instance.value,
            {"prompt": SAMPLE_PROMPT, "steps": SAMPLE_STEP_COUNT, **extra_instructions}
        )

        promptless_recipe = context.helper.generation.build_recipe(
            create_sample_generation_request(parameters={"steps": SAMPLE_STEP_COUNT}, inputSlots=[]),
            model_tags=MODEL_TAGS,
            inception_date=SAMPLE_INCEPTION_DATE
        )
        self.assertIsNone(promptless_recipe.input_assets)
        self.assertEqual(promptless_recipe.prompt.actual_instance.kind, PromptKind.INSTRUCTIONS)
        self.assertEqual(promptless_recipe.prompt.actual_instance.value, {"steps": SAMPLE_STEP_COUNT})
        self.assertEqual(context.helper.generation.get_prompt(request_with_duplicate_assets), SAMPLE_PROMPT)
        self.assertIsNone(
            context.helper.generation.get_prompt(create_sample_generation_request(parameters={"steps": SAMPLE_STEP_COUNT}))
        )

    async def test_poll_until_completion_timeout_and_cancellation(self) -> None:
        expected_attempts = 3
        expected_resolved_value = "ready"
        attempt_count = 0

        async def check_completion() -> PollCheckResult[str]:
            nonlocal attempt_count
            attempt_count += 1
            return (
                PollCheckResult(is_done=True, value=expected_resolved_value)
                if attempt_count >= expected_attempts
                else PollCheckResult(is_done=False)
            )

        resolved_value = await GenerationApiHelper.poll_until(
            check_completion,
            interval_milliseconds=SAMPLE_POLL_INTERVAL_MILLISECONDS,
            maximum_interval_milliseconds=SAMPLE_POLL_MAXIMUM_INTERVAL_MILLISECONDS,
            timeout_milliseconds=SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS
        )
        self.assertEqual(resolved_value, expected_resolved_value)
        self.assertEqual(attempt_count, expected_attempts)

        async def never_done() -> PollCheckResult[str]:
            return PollCheckResult(is_done=False)

        with self.assertRaises(GenerationError) as timeout_context:
            await GenerationApiHelper.poll_until(
                never_done,
                interval_milliseconds=SAMPLE_POLL_INTERVAL_MILLISECONDS,
                maximum_interval_milliseconds=SAMPLE_POLL_INTERVAL_MILLISECONDS,
                timeout_milliseconds=SAMPLE_POLL_TIMEOUT_MILLISECONDS
            )
        self.assertEqual(timeout_context.exception.code, GenerationErrorCode.TIMEOUT)

        pre_cancelled_event = asyncio.Event()
        pre_cancelled_event.set()
        with self.assertRaises(GenerationError) as pre_cancel_context:
            await GenerationApiHelper.poll_until(
                never_done,
                interval_milliseconds=SAMPLE_POLL_INTERVAL_MILLISECONDS,
                timeout_milliseconds=SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
                cancel_event=pre_cancelled_event
            )
        self.assertEqual(pre_cancel_context.exception.code, GenerationErrorCode.CANCELLED)

        mid_sleep_event = asyncio.Event()
        mid_sleep_attempts = 0
        event_loop = asyncio.get_running_loop()

        async def cancel_during_sleep() -> PollCheckResult[str]:
            nonlocal mid_sleep_attempts
            mid_sleep_attempts += 1
            event_loop.call_later(0.005, mid_sleep_event.set)
            return PollCheckResult(is_done=False)

        with self.assertRaises(GenerationError) as mid_sleep_context:
            await GenerationApiHelper.poll_until(
                cancel_during_sleep,
                interval_milliseconds=SAMPLE_POLL_LONG_TIMEOUT_MILLISECONDS,
                timeout_milliseconds=SAMPLE_POLL_MID_SLEEP_TIMEOUT_MILLISECONDS,
                cancel_event=mid_sleep_event
            )
        self.assertEqual(mid_sleep_context.exception.code, GenerationErrorCode.CANCELLED)
        self.assertEqual(mid_sleep_attempts, 1)

    def test_build_recipe_ui_uses_parameter_schema_semantics_and_overrides(self) -> None:
        from picteus_extension_sdk.api_helper.generation_api_helper import RecipeUiExtraField
        from picteus_extension_sdk.generated.view_kit import number_meter, string

        context = create_mock_api_helper_context()
        request = create_sample_generation_request(
            outputFormat="webp",
            outputCount=2,
            aiModel={
                "technicalId": "sample-model",
                "name": "Sample Model",
                "modalities": [],
                "specifications": {
                    "imageGeneration": {
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "prompt": {"type": "string", "title": "Prompt", "semantics": {"role": "prompt"}},
                                "size": {"type": "string", "title": "Size", "semantics": {"role": "dimensions"}},
                                "width": {"type": "integer", "title": "Width", "semantics": {"role": "width"}},
                                "seed": {"type": "integer", "title": "Seed", "semantics": {"role": "seed"}},
                                "enhancePrompt": {"type": "boolean", "title": "Enhance prompt", "semantics": {"role": "promptEnhancement"}},
                                "outputCompression": {"type": "integer", "title": "Output compression"},
                                "hiddenField": {"type": "string", "title": "Hidden field"}
                            }
                        }
                    }
                }
            },
            parameters={
                "prompt": "A lighthouse at dusk",
                "size": "1024x768",
                "width": 1024,
                "seed": 42,
                "enhancePrompt": True,
                "outputCompression": 85,
                "hiddenField": "skip-me"
            }
        )

        ui_container = context.helper.generation.build_recipe_ui(
            request,
            excluded_parameter_keys=["hiddenField"],
            should_include_output_count=True,
            parameter_overrides={
                "outputCompression": number_meter(value=85.0, minimum=0.0, maximum=100.0, unit="%")
            },
            extra_fields=[RecipeUiExtraField(label="Upsampled prompt", element=string(value="Expanded prompt"))]
        )

        self.assertEqual(len(ui_container.elements), 2)
        prompt_surface = ui_container.elements[0]
        self.assertEqual(prompt_surface.type, "surface")
        self.assertEqual(prompt_surface.title, "Prompt")
        self.assertEqual(prompt_surface.elements[0].value, "A lighthouse at dusk")
        self.assertEqual(prompt_surface.elements[0].role, GenerationParameterRole.PROMPT)

        parameters_surface = ui_container.elements[1]
        self.assertEqual(parameters_surface.type, "surface")
        self.assertEqual(parameters_surface.title, "Parameters")
        table_element = parameters_surface.elements[0]
        rows_by_label = {row.cells[0].value: row.cells[1] for row in table_element.rows}

        self.assertNotIn("Prompt", rows_by_label)
        self.assertEqual(rows_by_label["Size"].type, "dimensions")
        self.assertEqual(rows_by_label["Size"].width, 1024)
        self.assertEqual(rows_by_label["Size"].height, 768)
        self.assertEqual(rows_by_label["Size"].role, GenerationParameterRole.DIMENSIONS)
        self.assertEqual(rows_by_label["Width"].unit, "px")
        self.assertEqual(rows_by_label["Width"].role, GenerationParameterRole.WIDTH)
        self.assertEqual(rows_by_label["Seed"].role, GenerationParameterRole.SEED)
        self.assertEqual(rows_by_label["Enhance prompt"].type, "boolean")
        self.assertEqual(rows_by_label["Enhance prompt"].role, GenerationParameterRole.PROMPT_ENHANCEMENT)
        self.assertEqual(rows_by_label["Output compression"].type, "number-meter")
        self.assertNotIn("Hidden field", rows_by_label)
        self.assertEqual(rows_by_label["Output format"].value, "WEBP")
        self.assertEqual(rows_by_label["Output format"].role, GenerationParameterRole.OUTPUT_FORMAT)
        self.assertEqual(rows_by_label["Output count"].value, 2.0)
        self.assertEqual(rows_by_label["Upsampled prompt"].value, "Expanded prompt")

    def test_parameter_schema_ordering_and_with_prompt_parameter(self) -> None:
        base_schema = GenerationApiHelper.create_parameters_schema(
            {
                "seed": {"type": "integer", "title": "Seed"},
                "width": {"type": "integer", "title": "Width"},
                "height": {"type": "integer", "title": "Height"}
            },
            ["width", "height"]
        )
        self.assertEqual(list(base_schema["properties"].keys()), ["width", "height", "seed"])
        self.assertEqual(base_schema["required"], ["width", "height"])

        with_required_prompt = GenerationApiHelper.with_prompt_parameter(base_schema, required=True, maximum_length=1000)
        self.assertEqual(list(with_required_prompt["properties"].keys()), ["prompt", "width", "height", "seed"])
        self.assertEqual(with_required_prompt["required"], ["prompt", "width", "height"])
        self.assertEqual(with_required_prompt["properties"]["prompt"]["minLength"], 1)
        self.assertEqual(with_required_prompt["properties"]["prompt"]["maxLength"], 1000)
        self.assertEqual(with_required_prompt["properties"]["prompt"]["semantics"], {"role": GenerationParameterRole.PROMPT.value})

        with_optional_prompt = GenerationApiHelper.with_prompt_parameter(base_schema, required=False)
        self.assertEqual(list(with_optional_prompt["properties"].keys()), ["width", "height", "prompt", "seed"])
        self.assertEqual(with_optional_prompt["required"], ["width", "height"])
        self.assertNotIn("minLength", with_optional_prompt["properties"]["prompt"])

    def test_build_recipe_derives_aspect_ratio_from_semantic_roles(self) -> None:
        context = create_mock_api_helper_context()

        def make_request(properties: Dict[str, Any], parameters: Dict[str, Any]) -> Any:
            return create_sample_generation_request(
                aiModel={
                    "technicalId": "sample-model",
                    "name": "Sample Model",
                    "modalities": [],
                    "specifications": {
                        "imageGeneration": {
                            "parameters": {"type": "object", "properties": properties}
                        }
                    }
                },
                parameters=parameters
            )

        aspect_ratio_schema = {
            "prompt": {"type": "string", "semantics": {"role": GenerationParameterRole.PROMPT.value}},
            "aspectRatio": {"type": "string", "semantics": {"role": GenerationParameterRole.ASPECT_RATIO.value}},
            "width": {"type": "integer", "semantics": {"role": GenerationParameterRole.WIDTH.value}},
            "height": {"type": "integer", "semantics": {"role": GenerationParameterRole.HEIGHT.value}}
        }

        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "16:9"}), model_tags=MODEL_TAGS).aspect_ratio, 1.7778)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "4/3"}), model_tags=MODEL_TAGS).aspect_ratio, 1.3333)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "widescreen_16_9"}), model_tags=MODEL_TAGS).aspect_ratio, 1.7778)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "social_story_9_16"}), model_tags=MODEL_TAGS).aspect_ratio, 0.5625)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "square_hd"}), model_tags=MODEL_TAGS).aspect_ratio, 1.0)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "1920:1080"}), model_tags=MODEL_TAGS).aspect_ratio, 1.7778)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "auto", "width": 1024, "height": 768}), model_tags=MODEL_TAGS).aspect_ratio, 1.3333)
        self.assertIsNone(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "auto"}), model_tags=MODEL_TAGS).aspect_ratio)

        dimensions_schema = {
            "prompt": {"type": "string", "semantics": {"role": GenerationParameterRole.PROMPT.value}},
            "size": {"type": "string", "semantics": {"role": GenerationParameterRole.DIMENSIONS.value}}
        }
        self.assertEqual(context.helper.generation.build_recipe(make_request(dimensions_schema, {"prompt": SAMPLE_PROMPT, "size": "1536x1024"}), model_tags=MODEL_TAGS).aspect_ratio, 1.5)
        self.assertIsNone(context.helper.generation.build_recipe(make_request(dimensions_schema, {"prompt": SAMPLE_PROMPT, "size": "auto"}), model_tags=MODEL_TAGS).aspect_ratio)
        self.assertEqual(context.helper.generation.build_recipe(make_request(aspect_ratio_schema, {"prompt": SAMPLE_PROMPT, "aspectRatio": "16:9"}), model_tags=MODEL_TAGS, aspect_ratio=2.0).aspect_ratio, 2.0)


if __name__ == "__main__":
    unittest.main()
