import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { strict as assert } from "node:assert/strict";

import {
  generateBackEndWireTypeScriptCode,
  generateSdkPythonCode,
  generateSdkTypeScriptCode
} from "../src/emitter/sdk/sdkGenerator.js";
import { SdkSpec } from "../src/emitter/sdk/sdkModel.js";


const testDirectoryPath = dirname(fileURLToPath(import.meta.url));
const factoryRootPath = resolve(testDirectoryPath, "..");

const sampleSdkSpec: SdkSpec =
  {
    openApiSource:
      {
        tsImportPath: "../picteus-ws-client",
        pyImportModule: "picteus_ws_client",
        backEndImportPath: "../dtos/app.dtos"
      },
    openApiModels: [ "AiModel" ],
    enums: [
      {
        name: "InstructionReturnedErrorCause",
        summary: "Cause of an InstructionReturnedError.",
        isInternal: false,
        members: [
          { name: "Cancel", value: "cancel" },
          { name: "Error", value: "error" }
        ]
      },
      {
        name: "ExtensionChannel",
        isInternal: true,
        members: [
          { name: "DeclareAiModels", value: "extension.declareAiModels" }
        ]
      }
    ],
    unions: [
      {
        name: "LogLevel",
        isInternal: false,
        variants: [
          { kind: "literal", name: "\"debug\"", literalValue: "debug" },
          { kind: "literal", name: "\"error\"", literalValue: "error" }
        ]
      },
      {
        name: "OutcomeResult",
        isInternal: false,
        variants: [
          { kind: "model", name: "Versions" },
          { kind: "model", name: "ComputeImageCaption" }
        ]
      }
    ],
    models: [
      {
        name: "Versions",
        pythonKind: "dataclass",
        isInternal: false,
        properties: [
          { name: "current", optional: false, type: { kind: "string", name: "string" } },
          { name: "previous", optional: true, type: { kind: "string", name: "string" } }
        ]
      },
      {
        name: "VersionsWithUpgrade",
        baseModelName: "Versions",
        pythonKind: "typedDict",
        isInternal: true,
        properties: [
          { name: "upgrade", optional: false, type: { kind: "boolean", name: "boolean" } }
        ]
      },
      {
        name: "ComputeImageCaption",
        pythonKind: "typedDict",
        isInternal: false,
        isBackEndWire: true,
        properties: [
          { name: "aiModel", optional: false, type: { kind: "openApiModel", name: "AiModel" } },
          { name: "question", optional: false, type: { kind: "string", name: "string" } }
        ]
      },
      {
        name: "OpaqueContext",
        pythonKind: "typedDict",
        isInternal: false,
        isRecordAlias: true,
        properties: []
      }
    ]
  };

describe("SDK code generation", () =>
{
  test("generates TypeScript enums, unions, interfaces, and OpenAPI imports", (): void =>
  {
    const typeScriptCode = generateSdkTypeScriptCode(sampleSdkSpec);

    assert.match(typeScriptCode, /import \{ AiModel } from "\.\.\/picteus-ws-client";/);
    assert.match(typeScriptCode, /export enum InstructionReturnedErrorCause[\s\S]*Cancel = "cancel"[\s\S]*Error = "error"/);
    assert.match(typeScriptCode, /export enum ExtensionChannel[\s\S]*DeclareAiModels = "extension\.declareAiModels"/);
    assert.match(typeScriptCode, /export type LogLevel = "debug" \| "error";/);
    assert.match(typeScriptCode, /export type OpaqueContext = Record<string, unknown>;/);
    assert.match(typeScriptCode, /export interface VersionsWithUpgrade extends Versions/);
    assert.match(typeScriptCode, /readonly aiModel: AiModel;/);
  });

  test("generates back-end wire TypeScript file filtered to @backEndWire declarations with back-end DTO imports", (): void =>
  {
    const backEndWireCode = generateBackEndWireTypeScriptCode(sampleSdkSpec);
    assert.ok(backEndWireCode !== undefined);

    assert.match(backEndWireCode, /import \{ AiModel } from "\.\.\/dtos\/app\.dtos";/);
    assert.match(backEndWireCode, /export interface ComputeImageCaption/);
    assert.doesNotMatch(backEndWireCode, /export interface Versions\b/);
    assert.doesNotMatch(backEndWireCode, /export enum InstructionReturnedErrorCause/);
  });

  test("generates Python StrEnum, Literal, dataclass, flattened TypedDict, and filtered __all__", (): void =>
  {
    const pythonCode = generateSdkPythonCode(sampleSdkSpec);

    assert.match(pythonCode, /from __future__ import annotations/);
    assert.match(pythonCode, /from dataclasses import dataclass/);
    assert.match(pythonCode, /from enum import StrEnum/);
    assert.match(pythonCode, /from typing import Any, Dict,/);
    assert.match(pythonCode, /from picteus_ws_client import AiModel/);
    assert.match(pythonCode, /class InstructionReturnedErrorCause\(StrEnum\):[\s\S]*CANCEL = "cancel"[\s\S]*ERROR = "error"/);
    assert.match(pythonCode, /DECLARE_AI_MODELS = "extension\.declareAiModels"/);
    assert.match(pythonCode, /LogLevel = Literal\["debug", "error"]/);
    assert.match(pythonCode, /OpaqueContext = Dict\[str, Any]/);
    assert.match(pythonCode, /@dataclass\nclass Versions:/);
    // VersionsWithUpgrade is a TypedDict extending a dataclass, so ancestor fields must be flattened
    assert.match(pythonCode, /class VersionsWithUpgrade\(TypedDict\):[\s\S]*current: str[\s\S]*previous: NotRequired\[str][\s\S]*upgrade: bool/);
    // Literal unions stay before models while model-referencing unions must be emitted after models to avoid import-time NameError
    const literalUnionIndex = pythonCode.indexOf("LogLevel = Literal");
    const lastModelIndex = pythonCode.indexOf("class ComputeImageCaption(TypedDict):");
    const modelUnionIndex = pythonCode.indexOf("OutcomeResult = Union[Versions, ComputeImageCaption]");
    assert.ok(literalUnionIndex >= 0 && literalUnionIndex < lastModelIndex, "Scalar/literal union should appear before models");
    assert.ok(modelUnionIndex > lastModelIndex, "Model-referencing union must appear after models");
    // Internal symbols must be excluded from __all__
    const allMatch = pythonCode.match(/__all__ = \[([\s\S]*?)]/);
    assert.ok(allMatch !== null, "__all__ must be emitted");
    assert.match(allMatch[1], /"InstructionReturnedErrorCause"/);
    assert.match(allMatch[1], /"OutcomeResult"/);
    assert.match(allMatch[1], /"Versions"/);
    assert.match(allMatch[1], /"ComputeImageCaption"/);
    assert.match(allMatch[1], /"OpaqueContext"/);
    assert.doesNotMatch(allMatch[1], /"ExtensionChannel"/);
    assert.doesNotMatch(allMatch[1], /"VersionsWithUpgrade"/);
  });

  test("emitted dist/sdk artifacts from src/sdk/index.tsp exist and contain standardized symbols", (): void =>
  {
    const typeScriptFilePath = join(factoryRootPath, "dist", "sdk", "typescript", "sdkModels.ts");
    const backEndWireFilePath = join(factoryRootPath, "dist", "sdk", "typescript", "extensionWireModels.ts");
    const pythonFilePath = join(factoryRootPath, "dist", "sdk", "python", "sdk_models.py");
    assert.equal(existsSync(typeScriptFilePath), true, "Expected dist/sdk/typescript/sdkModels.ts to exist");
    assert.equal(existsSync(backEndWireFilePath), true, "Expected dist/sdk/typescript/extensionWireModels.ts to exist");
    assert.equal(existsSync(pythonFilePath), true, "Expected dist/sdk/python/sdk_models.py to exist");

    const typeScriptContent = readFileSync(typeScriptFilePath, "utf8");
    const backEndWireContent = readFileSync(backEndWireFilePath, "utf8");
    const pythonContent = readFileSync(pythonFilePath, "utf8");
    assert.match(backEndWireContent, /from "\.\.\/dtos\/app\.dtos";/);
    assert.match(backEndWireContent, /export interface ImageGenerationRequest/);
    assert.match(backEndWireContent, /export interface ImageGeneratePayload/);
    assert.match(backEndWireContent, /export interface ImageGeneratePollPayload/);
    assert.match(backEndWireContent, /export interface ImageGenerateCancelPayload/);
    assert.doesNotMatch(backEndWireContent, /export enum EventName/);
    assert.match(typeScriptContent, /export enum EventName/);
    assert.match(typeScriptContent, /ImageGenerate = "image\.generate"/);
    assert.match(typeScriptContent, /export enum ExtensionChannel/);
    assert.match(typeScriptContent, /ImageGeneratePoll = "image\.generate\.poll"/);
    assert.match(typeScriptContent, /ImageGenerateCancel = "image\.generate\.cancel"/);
    assert.match(typeScriptContent, /export interface ExtensionErrorDiagnostic/);
    assert.match(typeScriptContent, /export interface ExtensionErrorToast/);
    assert.match(typeScriptContent, /export interface ExtensionErrorOptions/);
    assert.match(typeScriptContent, /export type ExtensionErrorToastType = "info" \| "cancel" \| "error";/);
    assert.match(typeScriptContent, /export interface EventCommand/);
    assert.match(typeScriptContent, /export type GenerationProviderState = Record<string, unknown>;/);
    assert.match(typeScriptContent, /export interface ImageGenerationRequest/);
    assert.match(typeScriptContent, /export type ImageGenerationSubmitResult = ImageGenerationSubmittedResult \| ImageGenerationCompletedResult;/);
    assert.match(typeScriptContent, /export type ImageGenerationPollResult = ImageGenerationPendingResult \| ImageGenerationCompletedResult \| ImageGenerationFailedResult;/);
    assert.doesNotMatch(typeScriptContent, /export interface ImageGenerationOutcome\b/);
    assert.match(typeScriptContent, /Cancel = "cancel"/);
    assert.match(pythonContent, /class EventName\(StrEnum\):/);
    assert.match(pythonContent, /IMAGE_GENERATE = "image\.generate"/);
    assert.match(pythonContent, /class ExtensionChannel\(StrEnum\):/);
    assert.match(pythonContent, /IMAGE_GENERATE_POLL = "image\.generate\.poll"/);
    assert.match(pythonContent, /IMAGE_GENERATE_CANCEL = "image\.generate\.cancel"/);
    assert.match(pythonContent, /class ExtensionErrorDiagnostic\(TypedDict\):/);
    assert.match(pythonContent, /class ExtensionErrorToast\(TypedDict\):/);
    assert.match(pythonContent, /class ExtensionErrorOptions\(TypedDict\):/);
    assert.match(pythonContent, /ExtensionErrorToastType = Literal\["info", "cancel", "error"]/);
    assert.match(pythonContent, /class EventCommand\(TypedDict\):/);
    assert.match(pythonContent, /GenerationProviderState = Dict\[str, Any]/);
    assert.match(pythonContent, /class ImageGenerationRequest\(TypedDict\):/);
    assert.doesNotMatch(pythonContent, /class ImageGenerationOutcome\b/);
    assert.ok(
      pythonContent.indexOf("ImageGenerationPollResult = Union[") > pythonContent.indexOf("class ImageGenerationFailedResult(TypedDict):"),
      "ImageGenerationPollResult must be emitted after its variant models in Python"
    );
    const pythonAllMatch = pythonContent.match(/__all__ = \[([\s\S]*?)]/);
    assert.ok(pythonAllMatch !== null, "__all__ must be emitted in sdk_models.py");
    assert.match(pythonAllMatch[1], /"GenerationProviderState"/);
    assert.match(pythonAllMatch[1], /"ImageGenerationRequest"/);
    assert.match(pythonAllMatch[1], /"ImageGenerationSubmitResult"/);
    assert.match(pythonAllMatch[1], /"ImageGenerationPollResult"/);
    assert.doesNotMatch(pythonAllMatch[1], /"ImageGeneratePayload"/);
    assert.doesNotMatch(pythonAllMatch[1], /"ImageGeneratePollPayload"/);
    assert.doesNotMatch(pythonAllMatch[1], /"ImageGenerateCancelPayload"/);
    assert.match(pythonContent, /CANCEL = "cancel"/);
  });
});
