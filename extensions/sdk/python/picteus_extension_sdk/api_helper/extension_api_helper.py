from __future__ import annotations

from typing import Awaitable, Callable, List, Optional, Sequence, Union

from picteus_extension_sdk.api_helper.images_api_helper import ExecutorRunner
from picteus_extension_sdk.generated.sdk_models import ExtensionDiagnosticKey
from picteus_ws_client import (
    AiModel,
    Diagnostic,
    DiagnosticConcern,
    DiagnosticSeverity,
    ExtensionAiModel,
    ExtensionApi,
    Information,
    KeyedDiagnostic,
    Report
)


class ExtensionApiHelper:
    """High-level async helper wrapping extension-scoped ExtensionApi operations."""

    DEFAULT_AI_MODELS_DECLARATION_ERROR_TITLE: str = "AI models declaration failure"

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

    async def set_ai_models(
            self,
            models: Sequence[AiModel],
            *,
            should_clear_diagnostic: bool = True,
            diagnostic_key: str = ExtensionDiagnosticKey.AI_MODELS
    ) -> List[ExtensionAiModel]:
        model_list: List[AiModel] = list(models)
        stored_models: List[ExtensionAiModel] = await self._run_in_executor(
            lambda: self._extension_api.extension_set_ai_models(id=self._extension_id, ai_model=model_list)
        )
        if should_clear_diagnostic:
            await self.delete_diagnostics(key=diagnostic_key)
        return stored_models

    async def declare_ai_models(
            self,
            loader: Callable[[], Awaitable[Sequence[AiModel]]],
            *,
            diagnostic_key: str = ExtensionDiagnosticKey.AI_MODELS,
            error_title: str = DEFAULT_AI_MODELS_DECLARATION_ERROR_TITLE,
            format_error_explanation: Optional[Callable[[Exception], str]] = None,
            classify_concern: Optional[Callable[[Exception], DiagnosticConcern]] = None,
            action: Optional[str] = None
    ) -> Optional[List[ExtensionAiModel]]:
        try:
            models: Sequence[AiModel] = await loader()
            return await self.set_ai_models(models, should_clear_diagnostic=True, diagnostic_key=diagnostic_key)
        except Exception as error:
            explanation: str = (
                format_error_explanation(error)
                if format_error_explanation is not None
                else f"Failed to retrieve available AI models. Reason: {str(error)}"
            )
            concern: DiagnosticConcern = (
                classify_concern(error)
                if classify_concern is not None
                else DiagnosticConcern.CONNECTIVITY
            )
            await self.add_diagnostic(
                KeyedDiagnostic(
                    key=diagnostic_key,
                    severity=DiagnosticSeverity.ERROR,
                    concern=concern,
                    title=error_title,
                    explanation=explanation,
                    action=action
                )
            )
            return None
