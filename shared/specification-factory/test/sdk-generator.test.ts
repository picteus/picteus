import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { strict as assert } from "node:assert/strict";

import { generateSdkPythonCode, generateSdkTypeScriptCode } from "../src/emitter/sdk/sdkGenerator.js";
import { SdkSpec } from "../src/emitter/sdk/sdkModel.js";


const testDirectoryPath = dirname(fileURLToPath(import.meta.url));
const factoryRootPath = resolve(testDirectoryPath, "..");

const sampleSdkSpec: SdkSpec =
  {
    openApiSource:
      {
        tsImportPath: "../picteus-ws-client",
        pyImportModule: "picteus_ws_client"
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
        properties: [
          { name: "aiModel", optional: false, type: { kind: "openApiModel", name: "AiModel" } },
          { name: "question", optional: false, type: { kind: "string", name: "string" } }
        ]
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
    assert.match(typeScriptCode, /export interface VersionsWithUpgrade extends Versions/);
    assert.match(typeScriptCode, /readonly aiModel: AiModel;/);
  });

  test("generates Python StrEnum, Literal, dataclass, flattened TypedDict, and filtered __all__", (): void =>
  {
    const pythonCode = generateSdkPythonCode(sampleSdkSpec);

    assert.match(pythonCode, /from __future__ import annotations/);
    assert.match(pythonCode, /from dataclasses import dataclass/);
    assert.match(pythonCode, /from enum import StrEnum/);
    assert.match(pythonCode, /from picteus_ws_client import AiModel/);
    assert.match(pythonCode, /class InstructionReturnedErrorCause\(StrEnum\):[\s\S]*CANCEL = "cancel"[\s\S]*ERROR = "error"/);
    assert.match(pythonCode, /DECLARE_AI_MODELS = "extension\.declareAiModels"/);
    assert.match(pythonCode, /LogLevel = Literal\["debug", "error"]/);
    assert.match(pythonCode, /@dataclass\nclass Versions:/);
    // VersionsWithUpgrade is a TypedDict extending a dataclass, so ancestor fields must be flattened
    assert.match(pythonCode, /class VersionsWithUpgrade\(TypedDict\):[\s\S]*current: str[\s\S]*previous: NotRequired\[str][\s\S]*upgrade: bool/);
    // Internal symbols must be excluded from __all__
    const allMatch = pythonCode.match(/__all__ = \[([\s\S]*?)]/);
    assert.ok(allMatch !== null, "__all__ must be emitted");
    assert.match(allMatch[1], /"InstructionReturnedErrorCause"/);
    assert.match(allMatch[1], /"Versions"/);
    assert.match(allMatch[1], /"ComputeImageCaption"/);
    assert.doesNotMatch(allMatch[1], /"ExtensionChannel"/);
    assert.doesNotMatch(allMatch[1], /"VersionsWithUpgrade"/);
  });

  test("emitted dist/sdk artifacts from src/sdk/index.tsp exist and contain standardized symbols", (): void =>
  {
    const tsFilePath = join(factoryRootPath, "dist", "sdk", "typescript", "sdkModels.ts");
    const pyFilePath = join(factoryRootPath, "dist", "sdk", "python", "sdk_models.py");
    assert.equal(existsSync(tsFilePath), true, "Expected dist/sdk/typescript/sdkModels.ts to exist");
    assert.equal(existsSync(pyFilePath), true, "Expected dist/sdk/python/sdk_models.py to exist");

    const tsContent = readFileSync(tsFilePath, "utf8");
    const pyContent = readFileSync(pyFilePath, "utf8");
    assert.match(tsContent, /export enum EventName/);
    assert.match(tsContent, /export enum ExtensionChannel/);
    assert.match(tsContent, /export interface EventCommand/);
    assert.match(tsContent, /Cancel = "cancel"/);
    assert.match(pyContent, /class EventName\(StrEnum\):/);
    assert.match(pyContent, /class ExtensionChannel\(StrEnum\):/);
    assert.match(pyContent, /class EventCommand\(TypedDict\):/);
    assert.match(pyContent, /CANCEL = "cancel"/);
  });
});
