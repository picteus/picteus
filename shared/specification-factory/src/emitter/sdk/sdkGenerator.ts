import { CodeWriter } from "../codeWriter.js";
import {
  convertToUpperSnakeCase,
  createGeneratedFileHeader,
  formatTypeScriptArrayType,
  getFlattenedModelProperties,
  getOwnModelProperties,
  orderModelsByInheritance,
  writePythonEnumMembers,
  writeTypeScriptEnumMembers
} from "../common.js";
import { SdkEnum, SdkModel, SdkProperty, SdkSpec, SdkType, SdkUnion } from "./sdkModel.js";


interface PythonModelLayout
{

  readonly baseModel?: SdkModel;
  readonly canInheritBase: boolean;
  readonly properties: SdkProperty[];

}

function collectReferencedOpenApiModels(specification: SdkSpec): string[]
{
  const referenced = new Set<string>();

  function visitType(type: SdkType): void
  {
    if (type.kind === "openApiModel")
    {
      referenced.add(type.name);
      return;
    }
    if (type.kind === "array" && type.elementType !== undefined)
    {
      visitType(type.elementType);
      return;
    }
    if (type.kind === "union" && type.unionTypes !== undefined)
    {
      for (const unionType of type.unionTypes)
      {
        visitType(unionType);
      }
    }
  }

  for (const sdkUnion of specification.unions)
  {
    for (const variant of sdkUnion.variants)
    {
      visitType(variant);
    }
  }
  for (const model of specification.models)
  {
    for (const property of model.properties)
    {
      visitType(property.type);
    }
  }

  return Array.from(referenced).sort();
}

function resolveTypeScriptType(type: SdkType): string
{
  switch (type.kind)
  {
    case "string":
      return "string";
    case "int":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "unknown":
      return "unknown";
    case "enum":
    case "model":
    case "openApiModel":
    case "namedUnion":
      return type.name;
    case "array":
    {
      const elementType = resolveTypeScriptType(type.elementType ?? { kind: "unknown", name: "unknown" });
      return formatTypeScriptArrayType(elementType, type.elementType?.kind === "union");
    }
    case "record":
      return "Record<string, unknown>";
    case "literal":
      return type.name;
    case "union":
      return (type.unionTypes ?? []).map(unionType => resolveTypeScriptType(unionType)).join(" | ");
  }
}

function writeTypeScriptEnum(sdkEnum: SdkEnum, writer: CodeWriter): void
{
  writer.writeTsDoc({ documentation: sdkEnum });
  writer.interfaceBlock(`export enum ${sdkEnum.name}`, () =>
  {
    writeTypeScriptEnumMembers(sdkEnum.members, writer);
  });
  writer.blankLine();
}

function writeTypeScriptUnion(sdkUnion: SdkUnion, writer: CodeWriter): void
{
  const unionTypes = sdkUnion.variants.map(variant => resolveTypeScriptType(variant));
  writer.writeTsDoc({ documentation: sdkUnion });
  writer.writeLine(`export type ${sdkUnion.name} = ${unionTypes.join(" | ")};`);
  writer.blankLine();
}

function writeTypeScriptModel(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>,
  writer: CodeWriter
): void
{
  if (model.isRecordAlias === true)
  {
    writer.writeTsDoc({ documentation: model });
    writer.writeLine(`export type ${model.name} = Record<string, unknown>;`);
    writer.blankLine();
    return;
  }
  const extendsClause = model.baseModelName !== undefined ? ` extends ${model.baseModelName}` : "";
  const ownProperties = getOwnModelProperties(model, modelMap);
  writer.writeTsDoc({ documentation: model });
  writer.interfaceBlock(`export interface ${model.name}${extendsClause}`, () =>
  {
    for (const property of ownProperties)
    {
      const optionalMarker = property.optional === true ? "?" : "";
      writer.writeTsDoc({ documentation: property });
      writer.writeLine(`readonly ${property.name}${optionalMarker}: ${resolveTypeScriptType(property.type)};`);
    }
  });
  writer.blankLine();
}

function generateTypeScriptDeclarations(
  specification: SdkSpec,
  openApiImportPath?: string,
  referencedOpenApiModels: readonly string[] = collectReferencedOpenApiModels(specification)
): string
{
  const writer = new CodeWriter({ indentSize: 2 });
  writer.writeLines(createGeneratedFileHeader("//"));
  writer.blankLine();

  if (referencedOpenApiModels.length > 0 && openApiImportPath !== undefined)
  {
    writer.writeLine(`import { ${referencedOpenApiModels.join(", ")} } from ${JSON.stringify(openApiImportPath)};`);
    writer.blankLine();
  }

  const orderedModels = orderModelsByInheritance(specification.models);
  const modelMap = new Map(orderedModels.map(model => [ model.name, model ]));

  for (const sdkEnum of specification.enums)
  {
    writeTypeScriptEnum(sdkEnum, writer);
  }

  for (const sdkUnion of specification.unions)
  {
    writeTypeScriptUnion(sdkUnion, writer);
  }

  for (const model of orderedModels)
  {
    writeTypeScriptModel(model, modelMap, writer);
  }

  return writer.toString();
}

export function generateSdkTypeScriptCode(specification: SdkSpec): string
{
  return generateTypeScriptDeclarations(specification, specification.openApiSource?.tsImportPath);
}

export function generateBackEndWireTypeScriptCode(specification: SdkSpec): string | undefined
{
  const filteredSpecification: SdkSpec =
    {
      ...specification,
      enums: specification.enums.filter(sdkEnum => sdkEnum.isBackEndWire === true),
      unions: specification.unions.filter(sdkUnion => sdkUnion.isBackEndWire === true),
      models: specification.models.filter(model => model.isBackEndWire === true)
    };
  if (filteredSpecification.enums.length === 0 && filteredSpecification.unions.length === 0 && filteredSpecification.models.length === 0)
  {
    return undefined;
  }
  const referencedOpenApiModels = collectReferencedOpenApiModels(filteredSpecification);
  const backEndImportPath = specification.openApiSource?.backEndImportPath;
  if (referencedOpenApiModels.length > 0 && backEndImportPath === undefined)
  {
    throw new Error("The Picteus.Sdk namespace declares @backEndWire types referencing @openApiModel types, but @openApiSource is missing the back-end import path.");
  }
  return generateTypeScriptDeclarations(filteredSpecification, backEndImportPath, referencedOpenApiModels);
}

function isLiteralUnion(variants: readonly SdkType[]): boolean
{
  return variants.length > 0 && variants.every(variant => variant.kind === "literal");
}

function formatPythonUnionType(variants: readonly SdkType[]): string
{
  if (isLiteralUnion(variants) === true)
  {
    return `Literal[${variants.map(variant => variant.name).join(", ")}]`;
  }
  return `Union[${variants.map(variant => resolvePythonType(variant)).join(", ")}]`;
}

function resolvePythonType(type: SdkType): string
{
  switch (type.kind)
  {
    case "string":
      return "str";
    case "int":
      return "int";
    case "number":
      return "float";
    case "boolean":
      return "bool";
    case "unknown":
      return "Any";
    case "enum":
    case "model":
    case "openApiModel":
    case "namedUnion":
      return type.name;
    case "array":
      return `List[${resolvePythonType(type.elementType ?? { kind: "unknown", name: "unknown" })}]`;
    case "record":
      return "Dict[str, Any]";
    case "literal":
      return `Literal[${type.name}]`;
    case "union":
      return formatPythonUnionType(type.unionTypes ?? []);
  }
}

function resolvePythonModelLayout(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>
): PythonModelLayout
{
  const baseModel = model.baseModelName !== undefined ? modelMap.get(model.baseModelName) : undefined;
  const canInheritBase = baseModel !== undefined && baseModel.pythonKind === model.pythonKind;
  const properties = canInheritBase === true
    ? getOwnModelProperties(model, modelMap)
    : getFlattenedModelProperties(model, modelMap);
  return { baseModel, canInheritBase, properties };
}

function hasOptionalPropertyBeforeRequired(properties: readonly SdkProperty[]): boolean
{
  let hasSeenOptional = false;
  for (const property of properties)
  {
    if (property.optional === true)
    {
      hasSeenOptional = true;
    }
    else if (hasSeenOptional === true)
    {
      return true;
    }
  }
  return false;
}

function writePythonEnum(sdkEnum: SdkEnum, writer: CodeWriter): void
{
  writer.pythonBlock(`class ${sdkEnum.name}(StrEnum):`, () =>
  {
    writer.writePythonDocumentation(sdkEnum);
    writePythonEnumMembers(sdkEnum.members, writer, convertToUpperSnakeCase);
  });
  writer.blankLine();
  writer.blankLine();
}

function doesTypeReferenceLocalModel(
  type: SdkType,
  unionMap: ReadonlyMap<string, SdkUnion>,
  visitedUnions: Set<string>
): boolean
{
  switch (type.kind)
  {
    case "model":
      return true;
    case "array":
      return type.elementType !== undefined && doesTypeReferenceLocalModel(type.elementType, unionMap, visitedUnions);
    case "union":
      return (type.unionTypes ?? []).some(unionType => doesTypeReferenceLocalModel(unionType, unionMap, visitedUnions));
    case "namedUnion":
    {
      if (visitedUnions.has(type.name) === true)
      {
        return false;
      }
      visitedUnions.add(type.name);
      const referencedUnion = unionMap.get(type.name);
      if (referencedUnion === undefined)
      {
        return false;
      }
      return referencedUnion.variants.some(variant => doesTypeReferenceLocalModel(variant, unionMap, visitedUnions));
    }
    default:
      return false;
  }
}

function partitionPythonUnions(unions: readonly SdkUnion[]): { unionsBeforeModels: SdkUnion[]; unionsAfterModels: SdkUnion[] }
{
  const unionMap = new Map(unions.map(sdkUnion => [ sdkUnion.name, sdkUnion ]));
  const unionsBeforeModels: SdkUnion[] = [];
  const unionsAfterModels: SdkUnion[] = [];
  for (const sdkUnion of unions)
  {
    const visitedUnions = new Set<string>([ sdkUnion.name ]);
    const referencesLocalModel = sdkUnion.variants.some(variant => doesTypeReferenceLocalModel(variant, unionMap, visitedUnions));
    if (referencesLocalModel === true)
    {
      unionsAfterModels.push(sdkUnion);
    }
    else
    {
      unionsBeforeModels.push(sdkUnion);
    }
  }
  return { unionsBeforeModels, unionsAfterModels };
}

function writePythonUnion(sdkUnion: SdkUnion, writer: CodeWriter): void
{
  writer.writePythonInlineDocumentation(sdkUnion);
  writer.writeLine(`${sdkUnion.name} = ${formatPythonUnionType(sdkUnion.variants)}`);
  writer.blankLine();
  writer.blankLine();
}

function writePythonRecordAlias(model: SdkModel, writer: CodeWriter): void
{
  writer.writePythonInlineDocumentation(model);
  writer.writeLine(`${model.name} = Dict[str, Any]`);
  writer.blankLine();
  writer.blankLine();
}

function writePythonTypedDictModel(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>,
  writer: CodeWriter
): void
{
  const { baseModel, canInheritBase, properties } = resolvePythonModelLayout(model, modelMap);
  const baseClassName = canInheritBase === true && baseModel !== undefined ? baseModel.name : "TypedDict";

  writer.pythonBlock(`class ${model.name}(${baseClassName}):`, () =>
  {
    writer.writePythonDocumentation(model);
    if (properties.length === 0)
    {
      writer.writeLine("pass");
      return;
    }
    for (const property of properties)
    {
      const pythonType = resolvePythonType(property.type);
      const renderedType = property.optional === true ? `NotRequired[${pythonType}]` : pythonType;
      writer.writePythonInlineDocumentation(property);
      writer.writeLine(`${property.name}: ${renderedType}`);
    }
  });
  writer.blankLine();
  writer.blankLine();
}

function writePythonDataclassModel(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>,
  writer: CodeWriter
): void
{
  const { baseModel, canInheritBase, properties } = resolvePythonModelLayout(model, modelMap);
  const extendsClause = canInheritBase === true && baseModel !== undefined ? `(${baseModel.name})` : "";
  // We scan the flattened property chain so inherited optional properties before required fields also trigger kw_only
  const shouldUseKeywordOnly = hasOptionalPropertyBeforeRequired(getFlattenedModelProperties(model, modelMap));
  const decorator = shouldUseKeywordOnly === true ? "@dataclass(kw_only=True)" : "@dataclass";

  writer.writeLine(decorator);
  writer.pythonBlock(`class ${model.name}${extendsClause}:`, () =>
  {
    writer.writePythonDocumentation(model);
    if (properties.length === 0)
    {
      writer.writeLine("pass");
      return;
    }
    for (const property of properties)
    {
      const pythonType = resolvePythonType(property.type);
      writer.writePythonInlineDocumentation(property);
      if (property.optional === true)
      {
        writer.writeLine(`${property.name}: Optional[${pythonType}] = None`);
      }
      else
      {
        writer.writeLine(`${property.name}: ${pythonType}`);
      }
    }
  });
  writer.blankLine();
  writer.blankLine();
}

function collectPythonTypingImports(
  specification: SdkSpec,
  structuredModels: readonly SdkModel[],
  modelMap: ReadonlyMap<string, SdkModel>,
  hasRecordAliases: boolean
): string[]
{
  const typingImports = new Set<string>();
  if (hasRecordAliases === true)
  {
    typingImports.add("Any");
    typingImports.add("Dict");
  }

  function inspectUnionVariants(variants: readonly SdkType[]): void
  {
    if (isLiteralUnion(variants) === true)
    {
      typingImports.add("Literal");
      return;
    }
    typingImports.add("Union");
    for (const variant of variants)
    {
      inspectType(variant);
    }
  }

  function inspectType(type: SdkType): void
  {
    switch (type.kind)
    {
      case "unknown":
        typingImports.add("Any");
        break;
      case "record":
        typingImports.add("Any");
        typingImports.add("Dict");
        break;
      case "array":
        typingImports.add("List");
        if (type.elementType !== undefined)
        {
          inspectType(type.elementType);
        }
        break;
      case "literal":
        typingImports.add("Literal");
        break;
      case "union":
        inspectUnionVariants(type.unionTypes ?? []);
        break;
      default:
        break;
    }
  }

  for (const sdkUnion of specification.unions)
  {
    inspectUnionVariants(sdkUnion.variants);
  }

  for (const model of structuredModels)
  {
    const { properties } = resolvePythonModelLayout(model, modelMap);
    if (model.pythonKind === "typedDict")
    {
      typingImports.add("TypedDict");
    }
    for (const property of properties)
    {
      if (property.optional === true)
      {
        typingImports.add(model.pythonKind === "dataclass" ? "Optional" : "NotRequired");
      }
      inspectType(property.type);
    }
  }

  return Array.from(typingImports).sort();
}

function writePythonExports(
  specification: SdkSpec,
  orderedModels: readonly SdkModel[],
  writer: CodeWriter
): void
{
  const publicExports: string[] =
    [
      ...specification.enums.filter(sdkEnum => sdkEnum.isInternal === false).map(sdkEnum => sdkEnum.name),
      ...specification.unions.filter(sdkUnion => sdkUnion.isInternal === false).map(sdkUnion => sdkUnion.name),
      ...orderedModels.filter(model => model.isInternal === false).map(model => model.name)
    ];

  writer.writeLine("__all__ = [");
  writer.indent(() =>
  {
    for (let index = 0; index < publicExports.length; index++)
    {
      const comma = index < publicExports.length - 1 ? "," : "";
      writer.writeLine(`${JSON.stringify(publicExports[index])}${comma}`);
    }
  });
  writer.writeLine("]");
}

export function generateSdkPythonCode(specification: SdkSpec): string
{
  const writer = new CodeWriter({ indentSize: 4 });
  writer.writeLines(createGeneratedFileHeader("#"));
  writer.writeLine("from __future__ import annotations");
  writer.blankLine();

  const orderedModels = orderModelsByInheritance(specification.models);
  const recordAliasModels = orderedModels.filter(model => model.isRecordAlias === true);
  const structuredModels = orderedModels.filter(model => model.isRecordAlias !== true);
  const modelMap = new Map(structuredModels.map(model => [ model.name, model ]));

  if (structuredModels.some(model => model.pythonKind === "dataclass") === true)
  {
    writer.writeLine("from dataclasses import dataclass");
  }
  if (specification.enums.length > 0)
  {
    writer.writeLine("from enum import StrEnum");
  }

  const typingImports = collectPythonTypingImports(specification, structuredModels, modelMap, recordAliasModels.length > 0);
  if (typingImports.length > 0)
  {
    writer.writeLine(`from typing import ${typingImports.join(", ")}`);
  }

  const referencedOpenApiModels = collectReferencedOpenApiModels(specification);
  if (referencedOpenApiModels.length > 0 && specification.openApiSource !== undefined)
  {
    writer.blankLine();
    writer.writeLine(`from ${specification.openApiSource.pyImportModule} import ${referencedOpenApiModels.join(", ")}`);
  }

  writer.blankLine();
  writer.blankLine();

  const { unionsBeforeModels, unionsAfterModels } = partitionPythonUnions(specification.unions);

  for (const sdkEnum of specification.enums)
  {
    writePythonEnum(sdkEnum, writer);
  }

  for (const sdkUnion of unionsBeforeModels)
  {
    writePythonUnion(sdkUnion, writer);
  }

  for (const aliasModel of recordAliasModels)
  {
    writePythonRecordAlias(aliasModel, writer);
  }

  for (const model of structuredModels)
  {
    if (model.pythonKind === "dataclass")
    {
      writePythonDataclassModel(model, modelMap, writer);
    }
    else
    {
      writePythonTypedDictModel(model, modelMap, writer);
    }
  }

  for (const sdkUnion of unionsAfterModels)
  {
    writePythonUnion(sdkUnion, writer);
  }

  writePythonExports(specification, orderedModels, writer);

  return writer.toString();
}
