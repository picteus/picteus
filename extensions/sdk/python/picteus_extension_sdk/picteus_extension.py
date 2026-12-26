import asyncio
import datetime
import json
import logging
import os
import signal
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, is_dataclass
from logging import getLogger, basicConfig
from typing import Awaitable, Dict, Any, TypeVar, Callable, Optional, Never, List, Union

import aiohttp
import socketio
import urllib3

import picteus_ws_client
from picteus_extension_sdk import get_version, FrontIntent, BackIntent
from picteus_extension_sdk.api_helper import ApiHelper
from picteus_extension_sdk.errors import CallbackNotImplementedError, InstructionReturnedError
from picteus_extension_sdk.extension_error_handler import ExtensionErrorHandler
from picteus_extension_sdk.generated import sdk_models
from picteus_extension_sdk.generated.sdk_models import (
    ComputeImageCaption,
    ComputeImageEligibleTags,
    ComputeImageEmbedding,
    Entity,
    EventName,
    GenerationProviderState,
    ImageGenerationPollResult,
    ImageGenerationRequest,
    ImageGenerationResult,
    ImageGenerationSubmitResult,
    InstructionReturnedErrorCause,
    LogLevel,
    SetupReason,
    Versions
)
from picteus_extension_sdk.image_generation_handler import (
    ImageGenerationContext,
    ImageGenerationHandler,
    ImageGenerationHooks
)
from picteus_ws_client import (
    Manifest,
    GenerationRecipeVersion,
    TagsPlaceholder,
    Software,
    AiModel
)

Intent = Union[FrontIntent, BackIntent]

basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s.%(msecs)03d | %(process)d | %(threadName)s [%(levelname)5s]: %(message)s",
    datefmt="%H:%M:%S")

T = TypeVar("T")

EventValue = Dict[str, Any]

CommandParameters = Dict[str, Any]


class Helper:
    SOFTWARE: str = Software.PICTEUS
    GENERATION_RECIPE_SCHEMA_VERSION: int = GenerationRecipeVersion.NUMBER_2
    TAGS_PLACEHOLDER: str = TagsPlaceholder.LEFT_CURLY_BRACKET_TAGS_RIGHT_CURLY_BRACKET


class _ExtensionParameters:

    def __init__(self, parameters: sdk_models.ExtensionParameters):
        super().__init__()
        self._parameters: sdk_models.ExtensionParameters = parameters
        self.extension_id: str = parameters.get("extensionId", "")
        self.web_services_base_url: str = parameters.get("webServicesBaseUrl", "")
        self.api_key: str = parameters.get("apiKey", "")


def _scrub_bytes(an_object: Any) -> Any:
    if is_dataclass(an_object):
        an_object = asdict(an_object)
    if isinstance(an_object, dict):
        return {key: _scrub_bytes(value) for key, value in an_object.items()}
    elif isinstance(an_object, list):
        return [_scrub_bytes(item) for item in an_object]
    elif isinstance(an_object, (bytes, bytearray)):
        return "<bytes>"
    return an_object


class _MessageSender:

    _LOG_LEVELS: Dict[str, int] = {
        "debug": logging.DEBUG,
        "info": logging.INFO,
        "warn": logging.WARN,
        "error": logging.ERROR
    }

    def __init__(self, logger: logging.Logger, parameters: _ExtensionParameters, sio: socketio.AsyncClient,
                 to_string: Callable[[], str], context_id: Optional[str]) -> None:
        super().__init__()
        self.logger: logging.Logger = logger
        self.parameters: _ExtensionParameters = parameters
        self.sio: socketio.AsyncClient = sio
        self.to_string: Callable[[], str] = to_string
        self.context_id: Optional[str] = context_id
        self._maximum_payload_size_in_bytes: Optional[int] = None

    @property
    def maximum_payload_size_in_bytes(self):
        return self._maximum_payload_size_in_bytes

    @maximum_payload_size_in_bytes.setter
    def maximum_payload_size_in_bytes(self, value):
        self._maximum_payload_size_in_bytes = value

    async def send_log(self, message: str, level: LogLevel, entity: Optional[Entity] = None) -> None:
        log_level: Optional[int] = _MessageSender._LOG_LEVELS.get(level)
        if log_level is None:
            raise RuntimeError(f"Unhandled log level '{level}'")
        self.logger.log(log_level, message)
        log_value: sdk_models.LogInstruction = {"message": message, "level": level}
        if entity is not None:
            log_value["entity"] = entity
        await self.send_message(sdk_models.SocketEvent.INSTRUCTIONS, {"log": log_value})

    async def send_notification(self, value: Dict[str, Any]) -> None:
        await self.send_message(sdk_models.SocketEvent.INSTRUCTIONS, {"notification": value})

    async def launch_intent(self, intent: Intent, future: Optional[asyncio.Future]) -> None:
        def callback(the_value: sdk_models.IntentCallbackResult) -> None:
            self.logger.debug(
                f"Received a result related to the intent '{_scrub_bytes(intent)}' for {self.to_string()}")
            if future is not None:
                if "cancel" in the_value:
                    future.set_exception(
                        InstructionReturnedError(the_value["cancel"],
                                                 InstructionReturnedErrorCause.CANCEL))
                elif "error" in the_value:
                    future.set_exception(
                        InstructionReturnedError(the_value["error"],
                                                 InstructionReturnedErrorCause.ERROR))
                else:
                    future.set_result(the_value.get("value", None))

        # Removes recursively the "None" values, taken from https://stackoverflow.com/questions/20558699/python-how-to-recursively-remove-none-values-from-a-nested-data-structure-list
        def remove_none(an_object: T) -> T:
            if isinstance(an_object, (list, tuple, set)):
                return type(an_object)(
                    remove_none(object_property) for object_property in an_object if
                    object_property is not None)
            elif isinstance(an_object, dict):
                return type(an_object)(
                    (remove_none(object_key), remove_none(object_value)) for
                    object_key, object_value in
                    an_object.items() if
                    object_key is not None and object_value is not None)
            else:
                return an_object

        # We use the "SuperDataClass.__dict__()" method to turn the dataclass instance into a dictionary
        intent_dictionary: Dict[str, Any] = intent.__dict__
        intent_dictionary = remove_none(intent_dictionary)
        body: Dict[str, Any] = {"intent": intent_dictionary}
        await self.send_message(sdk_models.SocketEvent.INSTRUCTIONS, body, callback)

    async def send_acknowledgment(self, success: bool) -> None:
        acknowledgment: sdk_models.AcknowledgmentInstruction = {"success": success}
        await self.send_message(sdk_models.SocketEvent.INSTRUCTIONS, {"acknowledgment": acknowledgment})

    async def send_message(self, event: str, body: Dict[str, Any],
                           callback: Optional[Callable[[Any], Any]] = None) -> None:
        context_id = self.context_id
        self.logger.debug(
            f"Sending the message {_scrub_bytes(body)} through the '{event}' event for {self.to_string()}" + (
                f" attached to the context with id '{context_id}'" if context_id is not None else "") + (
                " and waiting for a callback" if callback is not None else ""))
        value: Dict[str, Any] = {"apiKey": self.parameters.api_key, "extensionId": self.parameters.extension_id,
                                 **body}
        if context_id is not None:
            value["contextId"] = context_id
        await self.sio.emit(event=event, data=value, namespace=None, callback=callback)


class Communicator:

    def __init__(self, logger: logging.Logger, sender: _MessageSender, queue: asyncio.Queue,
                 entity: Optional[Entity] = None) -> None:
        super().__init__()
        self.logger: logging.Logger = logger
        self._sender: _MessageSender = sender
        self._queue: asyncio.Queue = queue
        self._loop: asyncio.AbstractEventLoop = asyncio.get_running_loop()
        self._entity: Optional[Entity] = entity

    def for_entity(self, entity: Entity) -> "Communicator":
        self._entity = entity
        return self

    def _push_to_queue(self, item: Dict[str, Any]) -> None:
        if self._loop.is_running():
            try:
                is_same_loop: bool = asyncio.get_running_loop() is self._loop
            except RuntimeError:
                is_same_loop = False

            if is_same_loop:
                self._queue.put_nowait(item)
            else:
                self._loop.call_soon_threadsafe(self._queue.put_nowait, item)
        else:
            self._queue.put_nowait(item)

    def send_log(self, log: str, level: LogLevel, entity: Optional[Entity] = None) -> None:
        queue_item: Dict[str, Any] = {"sender": self._sender, "type": "log", "log": log, "level": level}
        actual_entity = entity if entity is not None else self._entity
        if actual_entity is not None:
            queue_item["entity"] = dict(actual_entity)
        self._push_to_queue(queue_item)

    def send_notification(self, value: Dict[str, Any]) -> None:
        self._push_to_queue({"sender": self._sender, "type": "notification", "notification": value})

    def send_acknowledgment(self, success: bool) -> None:
        self._push_to_queue({"sender": self._sender, "type": "acknowledgment", "acknowledgment": success})

    async def launch_intent(self, intent: Intent) -> T:
        future: asyncio.Future = self._loop.create_future()
        await self._queue.put({"sender": self._sender, "type": "intent", "intent": intent, "future": future})
        # We wait for the future to be set by the callback
        value = await future
        return value

    async def _send_message(self, event: str, body: Dict[str, Any],
                            callback: Optional[Callable[[Any], Any]] = None) -> None:
        await self._sender.send_message(event, body, callback)


SettingsValue = Dict[str, Any]


class PicteusExtension:

    @staticmethod
    def get_manifest() -> Manifest:
        with open(os.path.join(PicteusExtension.get_extension_home_directory_path(), "manifest.json"), "r") as file:
            string = file.read()
            manifest = Manifest.from_json(string)
            if manifest is None:
                raise RuntimeError("Could not load the manifest properly")
            return manifest

    @staticmethod
    def get_sdk_version() -> str:
        return get_version()

    @staticmethod
    def get_cache_directory_path() -> str:
        return os.path.abspath(os.path.join(PicteusExtension.get_extension_home_directory_path(), ".cache"))

    @staticmethod
    def get_extension_home_directory_path() -> str:
        return os.path.abspath(os.path.join(os.getcwd(), "."))

    SOFTWARE: str = Helper.SOFTWARE

    _IMAGE_COMPUTATION_EVENTS: frozenset[str] = frozenset({
        EventName.IMAGE_CREATED,
        EventName.IMAGE_UPDATED,
        EventName.IMAGE_TAGS_UPDATED,
        EventName.IMAGE_FEATURES_UPDATED,
        EventName.IMAGE_EMBEDDINGS_UPDATED,
        EventName.IMAGE_DELETED,
        EventName.IMAGE_COMPUTE_TAGS,
        EventName.IMAGE_COMPUTE_FEATURES,
        EventName.IMAGE_COMPUTE_EMBEDDINGS
    })

    def __init__(self) -> None:
        self.logger: logging.Logger = getLogger(__name__)
        self.logger.info(
            f"Instantiating the {self.to_string()} through the process with id '{os.getpid()}' relying on the SDK version '{PicteusExtension.get_sdk_version()}'")
        self.executor: Optional[ThreadPoolExecutor] = None
        self.parameters: _ExtensionParameters = _ExtensionParameters(self._get_parameters())
        if self.parameters.web_services_base_url.startswith("https://localhost"):
            # This prevents the warning "InsecureRequestWarning: Unverified HTTPS request is being made.", because we are invoking a local HTTPS endpoint with a self-signed certificate
            urllib3.disable_warnings()
        self.extension_id: str = self.parameters.extension_id
        self.web_services_base_url: str = self.parameters.web_services_base_url
        self.api_key: Optional[str] = self.parameters.api_key
        self.api_client: picteus_ws_client.ApiClient = self._get_api_web_services_client()
        self._api_helper: ApiHelper = ApiHelper(
            self.extension_id,
            lambda: PicteusExtension.get_manifest().name,
            self.get_image_api(),
            self.get_repository_api(),
            self.get_extension_api(),
            self.run_in_executor
        )
        self._error_handler: ExtensionErrorHandler = ExtensionErrorHandler(
            self._api_helper.extension,
            self.logger,
            self.to_string
        )
        self._image_generation_handler: ImageGenerationHandler = ImageGenerationHandler(
            self.get_generation_api(),
            self.run_in_executor,
            ImageGenerationHooks(
                on_generate_image=self.on_generate_image,
                on_submit_image_generation=self.on_submit_image_generation,
                on_poll_image_generation=self.on_poll_image_generation,
                on_cancel_image_generation=self.on_cancel_image_generation
            )
        )
        self.sio: Optional[socketio.AsyncClient] = None
        self.session: Optional[aiohttp.ClientSession] = None
        self.terminating: bool = False

    async def run(self) -> None:
        self.logger.info(f"Running the {self.to_string()}")
        self.terminating = False

        self.executor = ThreadPoolExecutor(max_workers=os.cpu_count())
        # We resort to a FIFO queue, so that messages are handled in creation order, and which is asynchronous so that the event loop is not blocked
        queue: asyncio.Queue = asyncio.Queue()

        def exception_handler(_loop, context):
            message = context["message"]
            # This is inspired from articles https://superfastpython.com/asyncio-task-exception-was-never-retrieved/ and https://superfastpython.com/asyncio-event-loop-exception-handler
            if message != "Task exception was never retrieved":
                self.logger.error(f"An unexpected exception with message {message} occurred")

        # We set an exception handler on the running loop
        asyncio.get_running_loop().set_exception_handler(exception_handler)

        async def on_internal_terminate(signal_number, _stack_frame):
            self.logger.info(f"Received the termination signal '{signal_number}' regarding the {self.to_string()}")
            self.terminating = True
            try:
                await self.on_terminate()
            except Exception as exception:
                self.logger.error(
                    f"An error occurred while terminating the {self.to_string()}. Reason: '{str(exception)}'")
            finally:
                try:
                    await self._disconnect_socket()
                except Exception as inner_exception:
                    self.logger.error(
                        f"An error occurred while exiting the {self.to_string()}. Reason: '{str(inner_exception)}'")
                finally:
                    self.logger.info(f"Exiting from the {self.to_string()}")
                    sys.exit()

        # We set a "SIGTERM" signal handler
        signal.signal(signal.SIGTERM, lambda signal_number, stack_frame: asyncio.create_task(
            on_internal_terminate(signal_number, stack_frame)))

        async def pump_log_and_notifications_messages() -> None:
            while True:
                try:
                    # We wait in an asynchronous way, i.e. without active polling, in order not to consume CPU cycles
                    data = await queue.get()
                    data_type: str = data["type"]
                    try:
                        sender: _MessageSender = data["sender"]
                        if data_type == "log":
                            await sender.send_log(data["log"], data["level"], data.get("entity"))
                        elif data_type == "notification":
                            await sender.send_notification(data["notification"])
                        elif data_type == "intent":
                            await sender.launch_intent(data["intent"], data.get("future", None))
                        elif data_type == "acknowledgment":
                            await sender.send_acknowledgment(data["acknowledgment"])
                        else:
                            self.logger.error(f"Unknown queue message with type '{data_type}'")
                    except Exception as inner_exception:
                        self.logger.error(
                            f"An error occurred while pumping the queue message of type {data_type}. Reason: '{str(inner_exception)}")
                except Exception as exception:
                    self.logger.error(f"An error occurred while pumping the queue message. Reason: '{str(exception)}")

        asyncio.get_running_loop().create_task(pump_log_and_notifications_messages())

        async def inner_initialize() -> None:
            if await self.on_initialize():
                try:
                    await self._connect_socket(queue)
                except Exception as inner_exception:
                    self.exit(2, inner_exception, "the connection failed")

        try:
            await inner_initialize()
        except Exception as initialize_exception:
            self.exit(1, initialize_exception, "the initialization failed")

    def to_string(self) -> str:
        return "extension" + ("" if not hasattr(self, "extension_id") else (
            f" with id '{self.extension_id}'")) + f" of class '{self.__class__.__name__}'"

    # noinspection PyMethodMayBeStatic
    async def on_initialize(self) -> bool:
        return True

    async def on_upgrade(self, communicator: Communicator, versions: Versions) -> None:
        pass

    async def on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None:
        pass

    # noinspection unused-parameter
    async def on_assess(self, communicator: Communicator, value: SettingsValue) -> None:
        await self._api_helper.extension.set_report([])

    async def on_declare_ai_models(self, communicator: Communicator, value: SettingsValue) -> None:
        pass

    async def on_terminate(self) -> None:
        pass

    async def on_event(self, communicator: Communicator, event: EventName, value: EventValue) -> Any | None:
        if event == EventName.IMAGE_CREATED:
            return await self.on_image_created(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_UPDATED:
            return await self.on_image_updated(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_DELETED:
            return await self.on_image_deleted(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_TAGS_UPDATED:
            return await self.on_image_tags_updated(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_FEATURES_UPDATED:
            return await self.on_image_features_updated(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_EMBEDDINGS_UPDATED:
            return await self.on_image_embeddings_updated(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_COMPUTE_TAGS:
            eligible_tags: Optional[List[ComputeImageEligibleTags]] = value.get("eligibleTags")
            if eligible_tags is not None:
                return await self.on_compute_image_eligible_tags(communicator, self._extract_event_value_id(value),
                                                                 eligible_tags)
            return await self.on_compute_image_tags(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_COMPUTE_FEATURES:
            captions: Optional[List[ComputeImageCaption]] = value.get("captions")
            if captions is not None:
                return await self.on_compute_image_captions(communicator, self._extract_event_value_id(value), captions)
            return await self.on_compute_image_features(communicator, self._extract_event_value_id(value))
        elif event == EventName.IMAGE_COMPUTE_EMBEDDINGS:
            embeddings: List[ComputeImageEmbedding] = value.get("embeddings", [])
            return await self.on_compute_image_embeddings(communicator, self._extract_event_value_id(value), embeddings)
        elif event == EventName.IMAGE_RUN_COMMAND:
            image_ids: List[str] = value["imageIds"]
            parameters: CommandParameters = value.get("parameters", {})
            return await self.on_images_command(communicator, self._extract_event_command_id(value), image_ids,
                                                parameters)
        elif event == EventName.PROCESS_RUN_COMMAND:
            parameters: CommandParameters = value.get("parameters", {})
            return await self.on_process_command(communicator, self._extract_event_command_id(value), parameters)
        elif event == EventName.TEXT_COMPUTE_EMBEDDINGS:
            text: str = value["text"]
            ai_model: Optional[AiModel] = value.get("aiModel")
            return await self.on_compute_text_embeddings(communicator, text, ai_model)
        elif event == EventName.IMAGE_GENERATE:
            await self._image_generation_handler.handle_generate(communicator, value)  # type: ignore[arg-type]
        return None

    async def on_image_created(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_image_updated(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_image_deleted(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_image_tags_updated(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_image_features_updated(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_image_embeddings_updated(self, communicator: Communicator, image_id: str) -> None:
        pass

    async def on_compute_image_tags(self, communicator: Communicator, image_id: str) -> None:
        raise CallbackNotImplementedError("on_compute_image_tags", self.to_string())

    async def on_compute_image_eligible_tags(self, communicator: Communicator, image_id: str,
                                             eligible_tags: List[ComputeImageEligibleTags]) -> None:
        raise CallbackNotImplementedError("on_compute_image_eligible_tags", self.to_string())

    async def on_compute_image_features(self, communicator: Communicator, image_id: str) -> None:
        raise CallbackNotImplementedError("on_compute_image_features", self.to_string())

    async def on_compute_image_captions(self, communicator: Communicator, image_id: str,
                                        captions: List[ComputeImageCaption]) -> None:
        raise CallbackNotImplementedError("on_compute_image_captions", self.to_string())

    async def on_compute_image_embeddings(self, communicator: Communicator, image_id: str,
                                          embeddings: List[ComputeImageEmbedding]) -> None:
        raise CallbackNotImplementedError("on_compute_image_embeddings", self.to_string())

    async def on_images_command(self, communicator: Communicator, command_id: str, image_ids: List[str],
                                parameters: CommandParameters) -> None:
        raise CallbackNotImplementedError("on_images_command", self.to_string())

    async def on_process_command(self, communicator: Communicator, command_id: str,
                                 parameters: CommandParameters) -> None:
        raise CallbackNotImplementedError("on_process_command", self.to_string())

    async def on_compute_text_embeddings(self, communicator: Communicator, text: str,
                                         ai_model: Optional[AiModel] = None) -> list[float]:
        raise CallbackNotImplementedError("on_compute_text_embeddings", self.to_string())

    async def on_generate_image(
            self,
            communicator: Communicator,
            request: ImageGenerationRequest,
            context: ImageGenerationContext
    ) -> ImageGenerationResult:
        raise CallbackNotImplementedError("on_generate_image", self.to_string())

    async def on_submit_image_generation(
            self,
            communicator: Communicator,
            request: ImageGenerationRequest
    ) -> ImageGenerationSubmitResult:
        raise CallbackNotImplementedError("on_submit_image_generation", self.to_string())

    async def on_poll_image_generation(
            self,
            communicator: Communicator,
            request: ImageGenerationRequest,
            provider_job_id: str,
            provider_state: Optional[GenerationProviderState] = None
    ) -> ImageGenerationPollResult:
        raise CallbackNotImplementedError("on_poll_image_generation", self.to_string())

    async def on_cancel_image_generation(
            self,
            communicator: Communicator,
            job_id: str,
            provider_job_id: Optional[str] = None,
            provider_state: Optional[GenerationProviderState] = None
    ) -> None:
        raise CallbackNotImplementedError("on_cancel_image_generation", self.to_string())

    async def run_in_executor(self, function: Callable) -> Any | None:
        return await asyncio.get_event_loop().run_in_executor(self.executor, function)

    def get_repository_api(self) -> picteus_ws_client.RepositoryApi:
        return picteus_ws_client.RepositoryApi(self.api_client)

    def get_collection_api(self) -> picteus_ws_client.CollectionApi:
        return picteus_ws_client.CollectionApi(self.api_client)

    def get_image_api(self) -> picteus_ws_client.ImageApi:
        return picteus_ws_client.ImageApi(self.api_client)

    def get_miscellaneous_api(self) -> picteus_ws_client.MiscellaneousApi:
        return picteus_ws_client.MiscellaneousApi(self.api_client)

    def get_api_secret_api(self) -> picteus_ws_client.ApiSecretApi:
        return picteus_ws_client.ApiSecretApi(self.api_client)

    def get_extension_api(self) -> picteus_ws_client.ExtensionApi:
        return picteus_ws_client.ExtensionApi(self.api_client)

    def get_image_attachment_api(self) -> picteus_ws_client.ImageAttachmentApi:
        return picteus_ws_client.ImageAttachmentApi(self.api_client)

    def get_generation_api(self) -> picteus_ws_client.GenerationApi:
        return picteus_ws_client.GenerationApi(self.api_client)

    def get_api_helper(self) -> ApiHelper:
        return self._api_helper

    def get_settings(self) -> SettingsValue:
        return self.get_extension_api().extension_get_settings(id=self.extension_id).value

    # noinspection PyMethodMayBeStatic
    def _get_parameters(self) -> sdk_models.ExtensionParameters:
        with open(os.path.join(PicteusExtension.get_extension_home_directory_path(), "parameters.json"), "r") as file:
            parameters = json.load(file)
            return parameters

    async def _connect_socket(self, queue) -> None:
        self.logger.info(f"Connecting the {self.to_string()} to the server")
        # The Socket.IO Python documentation is available at https://python-socketio.readthedocs.io/en/latest/client.html
        use_ssl: bool = self.web_services_base_url.startswith("https")
        tcp_connector = aiohttp.TCPConnector(ssl=use_ssl, verify_ssl=False if use_ssl else True)
        self.session = aiohttp.ClientSession(connector=tcp_connector)
        sio: socketio.AsyncClient = socketio.AsyncClient(logger=self.logger, http_session=self.session)
        self.sio = sio
        global_sender = _MessageSender(self.logger, self.parameters, sio, self.to_string, None)

        @sio.event
        async def connect() -> None:
            self.logger.info(f"The {self.to_string()} socket is connected")

            async def handle_response(result: sdk_models.ConnectionResult) -> None:
                maximum_payload_size_in_bytes: int = result.get("maximumPayloadSizeInBytes", -1)
                self.logger.debug(
                    f"The {self.to_string()} socket has a maximum payload size of {maximum_payload_size_in_bytes} bytes")
                global_sender.maximum_payload_size_in_bytes = maximum_payload_size_in_bytes

            connection_payload: sdk_models.ConnectionPayload = {
                "isOpen": True,
                "sdkVersion": PicteusExtension.get_sdk_version(),
                "environment": sdk_models.RuntimeEnvironment.PYTHON
            }
            await global_sender.send_message(sdk_models.SocketEvent.CONNECTION, dict(connection_payload), handle_response)

        @sio.event
        def connect_error(_data) -> None:
            self.logger.warning(f"The {self.to_string()} socket connection failed")

        @sio.event
        def disconnect() -> None:
            self.logger.info(f"The {self.to_string()} socket is disconnected")

        @sio.on(sdk_models.SocketEvent.EVENTS)
        async def on_message(event: sdk_models.EventCommand) -> Any | None:
            command: sdk_models.EventCommand = event
            channel: str = command["channel"]
            milliseconds: int = command["milliseconds"]
            context_id: str = command["contextId"]
            value: Dict[str, Any] = command["value"]
            # noinspection PyTypeHints
            timestamp: datetime = datetime.datetime.fromtimestamp(milliseconds / 1000.0, tz=datetime.timezone.utc)
            timestamp_string = timestamp.strftime("%H:%M:%S.%f")[:-3]
            self.logger.info(
                f"The {self.to_string()} received at {timestamp_string} the command {command} on channel '{channel}' attached to the context with id '{context_id}'")
            sender = _MessageSender(self.logger, self.parameters, sio, self.to_string, context_id)
            sender.maximum_payload_size_in_bytes = global_sender.maximum_payload_size_in_bytes
            entity: Optional[Entity] = self._compute_event_entity(channel, value)
            communicator = Communicator(self.logger, sender, queue, entity)

            async def handle_event() -> Any | None:
                try:
                    typed_channel: Union[EventName, sdk_models.ExtensionChannel] = sdk_models.ExtensionChannel(channel)
                except ValueError:
                    typed_channel = EventName(channel)
                assessment_failure_title: str = "Assessment failure"
                result: Any | None = None
                success: bool = False
                try:
                    if typed_channel == sdk_models.ExtensionChannel.SETTINGS:
                        settings_value = value["value"]
                        await self._run_lifecycle_callback(
                            "Settings management failure",
                            lambda: self.on_setup(communicator, settings_value, SetupReason.SETTINGS)
                        )
                        result = True
                        await self._run_lifecycle_callback(
                            assessment_failure_title,
                            lambda: self.on_assess(communicator, settings_value),
                            should_rethrow=False
                        )
                    elif typed_channel == sdk_models.ExtensionChannel.ASSESS:
                        await self._run_lifecycle_callback(
                            assessment_failure_title,
                            lambda: self.on_assess(communicator, value["value"]),
                            should_rethrow=False
                        )
                        result = True
                    elif typed_channel == sdk_models.ExtensionChannel.DECLARE_AI_MODELS:
                        try:
                            await self.on_declare_ai_models(communicator, value["value"])
                            result = {"success": True}
                        except Exception as declaration_exception:
                            result = {"success": False, "error": str(declaration_exception)}
                    elif typed_channel == sdk_models.ExtensionChannel.VERSIONS:
                        previous: Optional[str] = value.get("previous", None)
                        current: str = value["current"]
                        upgrade: bool = value["upgrade"]
                        if upgrade:
                            await self.on_upgrade(communicator, Versions(current, previous))
                        result = True
                    elif typed_channel == sdk_models.ExtensionChannel.READY:
                        settings_value = value["value"]
                        try:
                            await self.on_setup(communicator, settings_value, SetupReason.START)
                            result = True
                        except Exception as inner_exception:
                            await self._error_handler.report_callback_error("Setup failure", inner_exception)
                            self.exit(3, inner_exception,
                                      "an error occurred during the execution of the 'on_setup()' method on start: stopping the process")
                        await self._run_lifecycle_callback(
                            assessment_failure_title,
                            lambda: self.on_assess(communicator, settings_value),
                            should_rethrow=False
                        )
                    elif typed_channel == sdk_models.ExtensionChannel.IMAGE_GENERATE_POLL:
                        await self._image_generation_handler.handle_poll(communicator,
                                                                         value)  # type: ignore[arg-type]
                    elif typed_channel == sdk_models.ExtensionChannel.IMAGE_GENERATE_CANCEL:
                        await self._image_generation_handler.handle_cancel(communicator,
                                                                           value)  # type: ignore[arg-type]
                    else:
                        assert isinstance(typed_channel, EventName)
                        result = await self.on_event(communicator, typed_channel, value)
                    success = True
                except Exception as inner_exception:
                    # We want the process to continue even if an exception occurs
                    success = await self._error_handler.handle_event_error(
                        typed_channel,
                        communicator,
                        queue,
                        sender,
                        inner_exception
                    )
                    if typed_channel == sdk_models.ExtensionChannel.SETTINGS:
                        result = False
                finally:
                    # We use the synchronous variant because we want the events to be handled in creation order
                    communicator.send_acknowledgment(success)
                return result

            return await handle_event()

        await sio.connect(self.web_services_base_url, transports=["websocket"])

        try:
            # We wait forever
            await sio.wait()
        except Exception as exception:
            # This is expected and this happens when the process is terminated
            if self.terminating:
                pass
            else:
                self.logger.error(
                    f"An error occurred while listening to the server events. Reason: '{str(exception)}'")
        finally:
            if not self.terminating:
                try:
                    await self.on_terminate()
                finally:
                    await self._disconnect_socket()
            self.logger.debug(f"The {self.to_string()} socket loop is over")

    async def _run_lifecycle_callback(
            self,
            title: str,
            callback: Callable[[], Awaitable[None]],
            *,
            should_rethrow: bool = True
    ) -> None:
        try:
            await callback()
        except Exception as callback_exception:
            await self._error_handler.report_callback_error(title, callback_exception)
            if should_rethrow:
                raise

    async def _disconnect_socket(self) -> None:
        self.logger.info(f"Disconnecting the {self.to_string()} from the server")
        if self.sio is not None:
            await self.sio.disconnect()
            self.sio = None
            if self.session is not None:
                await self.session.close()
                self.session = None

    def exit(self, code: int, exception: Exception, message: str) -> Never:
        self.logger.error(f"For the {self.to_string()}, {message}. Reason: '{str(exception)}'")
        sys.exit(code)

    def _get_api_web_services_client(self) -> picteus_ws_client.ApiClient:
        # If there is no API key, we do not set it
        configuration = picteus_ws_client.Configuration(host=self.web_services_base_url,
                                                        api_key={"api-key": self.api_key} if self.api_key else None)
        configuration.verify_ssl = False
        return picteus_ws_client.ApiClient(configuration)

    def _compute_event_entity(self, channel: str, value: EventValue) -> Entity | None:
        if channel not in PicteusExtension._IMAGE_COMPUTATION_EVENTS:
            return None
        return {"type": "image", "id": self._extract_event_value_id(value)}

    # noinspection method-may-be-static
    def _extract_event_value_id(self, value: EventValue) -> str:
        return value["id"]

    # noinspection method-may-be-static
    def _extract_event_command_id(self, value: EventValue) -> str:
        return value["commandId"]


__all__ = [
    "CommandParameters",
    "Communicator",
    "EventValue",
    "Helper",
    "ImageGenerationContext",
    "Intent",
    "PicteusExtension",
    "SettingsValue"
]
