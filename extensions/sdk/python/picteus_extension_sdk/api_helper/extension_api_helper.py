from __future__ import annotations

from typing import List, Optional, Sequence, Union

from picteus_extension_sdk.api_helper.images_api_helper import ExecutorRunner
from picteus_ws_client import (
    AiModel,
    Diagnostic,
    ExtensionAiModel,
    ExtensionApi,
    Information,
    KeyedDiagnostic,
    Report
)


class ExtensionApiHelper:
    """High-level async helper wrapping extension-scoped ExtensionApi operations."""

    def __init__(self, extension_id: str, extension_api: ExtensionApi, run_in_executor: ExecutorRunner) -> None:
        self._extension_id: str = extension_id
        self._extension_api: ExtensionApi = extension_api
        self._run_in_executor: ExecutorRunner = run_in_executor

    async def set_report(
            self,
            diagnostics: Sequence[Diagnostic],
            information: Optional[Union[str, Information]] = None
    ) -> None:
        resolved_information: Optional[Information] = (
            Information(content=information)
            if isinstance(information, str)
            else information
        )
        report = Report(information=resolved_information, diagnostics=list(diagnostics))
        await self._run_in_executor(
            lambda: self._extension_api.extension_set_report(id=self._extension_id, report=report)
        )

    async def add_diagnostics(self, diagnostics: Sequence[KeyedDiagnostic]) -> None:
        diagnostic_list: List[KeyedDiagnostic] = list(diagnostics)
        if len(diagnostic_list) == 0:
            return
        await self._run_in_executor(
            lambda: self._extension_api.extension_add_diagnostics(
                id=self._extension_id,
                keyed_diagnostic=diagnostic_list
            )
        )

    async def add_diagnostic(self, diagnostic: KeyedDiagnostic) -> None:
        await self.add_diagnostics([diagnostic])

    async def delete_diagnostics(self, key: Optional[str] = None) -> None:
        await self._run_in_executor(
            lambda: self._extension_api.extension_delete_diagnostics(id=self._extension_id, key=key)
        )

    async def set_ai_models(self, models: Sequence[AiModel]) -> List[ExtensionAiModel]:
        model_list: List[AiModel] = list(models)
        return await self._run_in_executor(
            lambda: self._extension_api.extension_set_ai_models(id=self._extension_id, ai_model=model_list)
        )
