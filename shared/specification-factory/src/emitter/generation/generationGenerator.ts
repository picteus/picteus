import { CodeWriter } from "../codeWriter.js";
import {
  convertToUpperSnakeCase,
  createGeneratedFileHeader,
  writePythonEnumMembers,
  writeTypeScriptEnumMembers
} from "../common.js";
import { GENERATION_PARAMETER_JSON_SCHEMA_TYPES } from "./decorators.js";
import { GenerationParameterRoleSpec, GenerationSpec } from "./generationModel.js";


function formatConstraintEntries(role: GenerationParameterRoleSpec, shouldQuoteKeys: boolean): string
{
  const formatKey = (key: string): string => shouldQuoteKeys === true ? JSON.stringify(key) : key;
  const entries: string[] = [ `${formatKey("type")}: ${JSON.stringify(role.schemaType)}` ];
  if (role.minimum !== undefined)
  {
    entries.push(`${formatKey("minimum")}: ${role.minimum}`);
  }
  if (role.exclusiveMinimum !== undefined)
  {
    entries.push(`${formatKey("exclusiveMinimum")}: ${role.exclusiveMinimum}`);
  }
  if (role.pattern !== undefined)
  {
    entries.push(`${formatKey("pattern")}: ${JSON.stringify(role.pattern)}`);
  }
  return entries.join(", ");
}


export function generateGenerationTypeScriptCode(spec: GenerationSpec): string
{
  const writer = new CodeWriter({ indentSize: 2 });
  writer.writeLines(createGeneratedFileHeader("//"));
  writer.blankLine();

  const schemaTypeUnion = GENERATION_PARAMETER_JSON_SCHEMA_TYPES.map(schemaType => JSON.stringify(schemaType)).join(" | ");
  writer.writeLine(`export type GenerationParameterJsonSchemaType = ${schemaTypeUnion};`);
  writer.blankLine();

  writer.writeTsDoc({
    summary: "Validation constraints associated with a GenerationParameterRole."
  });
  writer.interfaceBlock("export interface GenerationParameterRoleConstraint", () =>
  {
    writer.writeLine("readonly type: GenerationParameterJsonSchemaType;");
    writer.writeLine("readonly minimum?: number;");
    writer.writeLine("readonly exclusiveMinimum?: number;");
    writer.writeLine("readonly pattern?: string;");
  });
  writer.blankLine();

  writer.writeTsDoc({ documentation: spec.enumDocumentation });
  writer.allmanBlock(`export enum ${spec.enumName}`, () =>
  {
    writeTypeScriptEnumMembers(spec.roles, writer);
  });
  writer.blankLine();

  writer.writeTsDoc({
    summary: "All supported GenerationParameterRole values in declaration order."
  });
  writer.writeLine(`export const GENERATION_PARAMETER_ROLES: readonly ${spec.enumName}[] = Object.values(${spec.enumName});`);
  writer.blankLine();

  writer.writeTsDoc({
    summary: "Read-only set of all supported GenerationParameterRole values for O(1) membership checks."
  });
  writer.writeLine("export const GENERATION_PARAMETER_ROLES_SET: ReadonlySet<string> = new Set<string>(GENERATION_PARAMETER_ROLES);");
  writer.blankLine();

  writer.writeTsDoc({
    summary: "Per-role JSON Schema type and value constraints."
  });
  writer.allmanBlock(
    `export const GENERATION_PARAMETER_ROLE_CONSTRAINTS: Readonly<Record<${spec.enumName}, GenerationParameterRoleConstraint>> =`,
    () =>
    {
      for (let index = 0; index < spec.roles.length; index++)
      {
        const role = spec.roles[index];
        const comma = index < spec.roles.length - 1 ? "," : "";
        writer.writeLine(`[${spec.enumName}.${role.name}]: { ${formatConstraintEntries(role, false)} }${comma}`);
      }
    },
    ";"
  );

  return writer.toString();
}

export function generateGenerationPythonCode(spec: GenerationSpec): string
{
  const writer = new CodeWriter({ indentSize: 4 });
  writer.writeLines(createGeneratedFileHeader("#"));
  writer.blankLine();
  writer.writeLine("from __future__ import annotations");
  writer.writeLine("from enum import Enum");
  writer.writeLine("from typing import Final, Literal, TypedDict");
  writer.blankLine();
  writer.blankLine();

  const pythonLiteralArgs = GENERATION_PARAMETER_JSON_SCHEMA_TYPES.map(schemaType => JSON.stringify(schemaType)).join(", ");
  writer.writeLine(`GenerationParameterJsonSchemaType = Literal[${pythonLiteralArgs}]`);
  writer.blankLine();
  writer.blankLine();

  writer.pythonBlock("class GenerationParameterRoleConstraint(TypedDict, total=False):", () =>
  {
    writer.writePythonDoc("Validation constraints associated with a GenerationParameterRole.");
    writer.writeLine("type: GenerationParameterJsonSchemaType");
    writer.writeLine("minimum: float");
    writer.writeLine("exclusiveMinimum: float");
    writer.writeLine("pattern: str");
  });
  writer.blankLine();
  writer.blankLine();

  writer.pythonBlock(`class ${spec.enumName}(str, Enum):`, () =>
  {
    writer.writePythonDocumentation(spec.enumDocumentation);
    writePythonEnumMembers(spec.roles, writer, convertToUpperSnakeCase);
  });
  writer.blankLine();
  writer.blankLine();

  writer.writeLine(`GENERATION_PARAMETER_ROLES: Final[tuple[${spec.enumName}, ...]] = tuple(${spec.enumName})`);
  writer.writeLine("GENERATION_PARAMETER_ROLES_SET: Final[frozenset[str]] = frozenset(role.value for role in GENERATION_PARAMETER_ROLES)");
  writer.blankLine();
  writer.blankLine();

  writer.writeLine(`GENERATION_PARAMETER_ROLE_CONSTRAINTS: Final[dict[${spec.enumName}, GenerationParameterRoleConstraint]] = {`);
  writer.indent(() =>
  {
    for (const role of spec.roles)
    {
      writer.writeLine(`${spec.enumName}.${convertToUpperSnakeCase(role.name)}: { ${formatConstraintEntries(role, true)} },`);
    }
  });
  writer.writeLine("}");

  return writer.toString();
}
