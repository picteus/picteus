import asyncio
import json
import os
import sys
from dataclasses import asdict
from typing import Dict, Any, List, Optional

from picteus_extension_sdk import PicteusExtension, Communicator, \
    SettingsValue, SetupReason, Versions, EventValue, EventName
from picteus_ws_client import AiModel, AiModelModality, Information, Report

blotter_file_path = os.path.join(os.getcwd(), "blotter.json")
blotter_events: List[Dict[str, Any]] = []


def save_blotter_file(id: str, value: Optional[Dict[str, Any]]) -> None:
    entry: Dict[str, Any] = {"id": id, "value": value}
    blotter_events.append(entry)
    print(f"Saving the blotter file '{blotter_file_path}' with new entry {entry}")

    def remove_nones(item: object) -> object:
        if isinstance(item, dict):
            return {
                aKey: remove_nones(aValue) for aKey, aValue in item.items() if aValue is not None
            }
        elif isinstance(item, list):
            return [remove_nones(aValue) for aValue in item if aValue is not None]
        else:
            return item

    with open(blotter_file_path, "w", encoding="utf-8") as file:
        json.dump(remove_nones(blotter_events), file, indent=2)


class TestPythonExtension(PicteusExtension):

    async def on_initialize(self) -> bool:
        result = await super().on_initialize()
        save_blotter_file("onInitialize", None)
        return result

    async def on_upgrade(self, communicator: Communicator, versions: Versions) -> None:
        await super().on_upgrade(communicator, versions)
        save_blotter_file("onUpgrade", asdict(versions))
        if "--failOnUpgrade" in sys.argv:
            raise Exception("onUpgrade")

    async def on_setup(self, communicator: Communicator, value: SettingsValue, reason: SetupReason) -> None:
        await super().on_setup(communicator, value, reason)
        save_blotter_file("onSetup", {"reason": str(reason), "value": value})
        if reason == SetupReason.START and "--failOnSetupStart" in sys.argv:
            raise Exception("onSetupStart")
        if reason == SetupReason.SETTINGS:
            if value.get("parameter") == "failOnSetupSettings":
                raise Exception("onSetupSettings")
            await self.on_declare_ai_models(communicator, value)

    async def on_declare_ai_models(self, communicator: Communicator, value: SettingsValue) -> None:
        await super().on_declare_ai_models(communicator, value)
        save_blotter_file("onDeclareAiModels", {"value": value})
        parameter = value.get("parameter")
        if parameter == "failOnDeclareAiModels":
            raise Exception("onDeclareAiModels")
        ai_models = [] if parameter == "emptyAiModels" else [
            AiModel(
                technical_id="model-1",
                name=f"Model {parameter if isinstance(parameter, str) else 'default'}",
                modalities=[AiModelModality.IMAGE_DOT_CAPTIONS]
            )
        ]
        await self.run_in_executor(
            lambda: self.get_extension_api().extension_set_ai_models(id=self.extension_id, ai_model=ai_models)
        )
        await self.run_in_executor(
            lambda: self.get_extension_api().extension_delete_diagnostics(id=self.extension_id, key="aiModels")
        )

    async def on_assess(self, communicator: Communicator, value: SettingsValue) -> None:
        await super().on_assess(communicator, value)
        save_blotter_file("onAssess", {"value": value})
        if value.get("parameter") == "failOnAssess":
            raise Exception("onAssess")
        report = Report(information=Information(content="Assessed successfully"), diagnostics=[])
        await self.run_in_executor(
            lambda: self.get_extension_api().extension_set_report(id=self.extension_id, report=report)
        )

    async def on_terminate(self) -> None:
        await super().on_terminate()
        save_blotter_file("onTerminate", None)

    async def on_event(self, communicator: Communicator, event: EventName, value: EventValue) -> Any | None:
        return await super().on_event(communicator, event, value)


asyncio.run(TestPythonExtension().run())
