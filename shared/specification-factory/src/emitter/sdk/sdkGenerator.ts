import { CodeWriter } from "../codeWriter.js";
import { convertToUpperSnakeCase, createGeneratedFileHeader, getOwnModelProperties } from "../common.js";
import { SdkEnum, SdkModel, SdkProperty, SdkSpec, SdkType, SdkUnion } from "./sdkModel.js";


function collectReferencedOpenApiModels(spec: SdkSpec): string[]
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

  for (const sdkUnion of spec.unions)
  {
    for (const variant of sdkUnion.variants)
    {
      visitType(variant);
    }
  }
  for (const model of spec.models)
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
      return type.elementType?.kind === "union" ? `(${elementType})[]` : `${elementType}[]`;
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
    for (let index = 0; index < sdkEnum.members.length; index++)
    {
      const member = sdkEnum.members[index];
      const comma = index < sdkEnum.members.length - 1 ? "," : "";
      writer.writeTsDoc({ documentation: member });
      writer.writeLine(`${member.name} = ${JSON.stringify(member.value)}${comma}`);
    }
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

function getFlattenedProperties(model: SdkModel, modelMap: ReadonlyMap<string, SdkModel>): SdkProperty[]
{
  const chain: SdkModel[] = [];
  let current: SdkModel | undefined = model;
  while (current !== undefined)
  {
    chain.unshift(current);
    current = current.baseModelName !== undefined ? modelMap.get(current.baseModelName) : undefined;
  }
  const seen = new Set<string>();
  const flattened: SdkProperty[] = [];
  for (const entry of chain)
  {
    for (const property of entry.properties)
    {
      if (seen.has(property.name) === false)
      {
        seen.add(property.name);
        flattened.push(property);
      }
    }
  }
  return flattened;
}

function orderModelsByInheritance(models: SdkModel[]): SdkModel[]
{
  const modelMap = new Map(models.map(model => [ model.name, model ]));
  const visited = new Set<string>();
  const ordered: SdkModel[] = [];

  function visit(model: SdkModel): void
  {
    if (visited.has(model.name) === true)
    {
      return;
    }
    if (model.baseModelName !== undefined)
    {
      const baseModel = modelMap.get(model.baseModelName);
      if (baseModel !== undefined)
      {
        visit(baseModel);
      }
    }
    visited.add(model.name);
    ordered.push(model);
  }

  for (const model of models)
  {
    visit(model);
  }
  return ordered;
}

function writeTypeScriptModel(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>,
  writer: CodeWriter
): void
{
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

export function generateSdkTypeScriptCode(spec: SdkSpec): string
{
  const writer = new CodeWriter({ indentSize: 2 });
  writer.writeLines(createGeneratedFileHeader("//"));
  writer.blankLine();

  const referencedOpenApiModels = collectReferencedOpenApiModels(spec);
  if (referencedOpenApiModels.length > 0 && spec.openApiSource !== undefined)
  {
    writer.writeLine(`import { ${referencedOpenApiModels.join(", ")} } from ${JSON.stringify(spec.openApiSource.tsImportPath)};`);
    writer.blankLine();
  }

  const orderedModels = orderModelsByInheritance(spec.models);
  const modelMap = new Map(orderedModels.map(model => [ model.name, model ]));

  for (const sdkEnum of spec.enums)
  {
    writeTypeScriptEnum(sdkEnum, writer);
  }

  for (const sdkUnion of spec.unions)
  {
    writeTypeScriptUnion(sdkUnion, writer);
  }

  for (const model of orderedModels)
  {
    writeTypeScriptModel(model, modelMap, writer);
  }

  return writer.toString();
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
    {
      const variants = type.unionTypes ?? [];
      if (variants.length > 0 && variants.every(variant => variant.kind === "literal") === true)
      {
        return `Literal[${variants.map(variant => variant.name).join(", ")}]`;
      }
      return `Union[${variants.map(variant => resolvePythonType(variant)).join(", ")}]`;
    }
  }
}

function writePythonEnum(sdkEnum: SdkEnum, writer: CodeWriter): void
{
  writer.writeLine(`class ${sdkEnum.name}(StrEnum):`);
  writer.indent(() =>
  {
    writer.writePythonDocumentation(sdkEnum);
    if (sdkEnum.members.length === 0)
    {
      writer.writeLine("pass");
      return;
    }
    for (const member of sdkEnum.members)
    {
      writer.writePythonInlineDocumentation(member);
      writer.writeLine(`${convertToUpperSnakeCase(member.name)} = ${JSON.stringify(member.value)}`);
    }
  });
  writer.blankLine();
  writer.blankLine();
}

function writePythonUnion(sdkUnion: SdkUnion, writer: CodeWriter): void
{
  writer.writePythonInlineDocumentation(sdkUnion);
  const allLiterals = sdkUnion.variants.length > 0 && sdkUnion.variants.every(variant => variant.kind === "literal");
  if (allLiterals === true)
  {
    const literalValues = sdkUnion.variants.map(variant => variant.name).join(", ");
    writer.writeLine(`${sdkUnion.name} = Literal[${literalValues}]`);
  }
  else
  {
    const unionTypes = sdkUnion.variants.map(variant => resolvePythonType(variant)).join(", ");
    writer.writeLine(`${sdkUnion.name} = Union[${unionTypes}]`);
  }
  writer.blankLine();
  writer.blankLine();
}

function writePythonTypedDictModel(
  model: SdkModel,
  modelMap: ReadonlyMap<string, SdkModel>,
  writer: CodeWriter
): void
{
  const baseModel = model.baseModelName !== undefined ? modelMap.get(model.baseModelName) : undefined;
  const canInheritBase = baseModel !== undefined && baseModel.pythonKind === "typedDict";
  const baseClassName = canInheritBase === true ? baseModel.name : "TypedDict";
  const properties = canInheritBase === true
    ? getOwnModelProperties(model, modelMap)
    : getFlattenedProperties(model, modelMap);

  writer.writeLine(`class ${model.name}(${baseClassName}):`);
  writer.indent(() =>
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
  const baseModel = model.baseModelName !== undefined ? modelMap.get(model.baseModelName) : undefined;
  const canInheritBase = baseModel !== undefined && baseModel.pythonKind === "dataclass";
  const extendsClause = canInheritBase === true ? `(${baseModel.name})` : "";
  const properties = canInheritBase === true
    ? getOwnModelProperties(model, modelMap)
    : getFlattenedProperties(model, modelMap);

  let hasOptionalBeforeRequired = false;
  let seenOptional = false;
  for (const property of properties)
  {
    if (property.optional === true)
    {
      seenOptional = true;
    }
    else if (seenOptional === true)
    {
      hasOptionalBeforeRequired = true;
    }
  }
  const decorator = hasOptionalBeforeRequired === true ? "@dataclass(kw_only=True)" : "@dataclass";

  writer.writeLine(decorator);
  writer.writeLine(`class ${model.name}${extendsClause}:`);
  writer.indent(() =>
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

export function generateSdkPythonCode(spec: SdkSpec): string
{
  const writer = new CodeWriter({ indentSize: 4 });
  writer.writeLines(createGeneratedFileHeader("#"));
  writer.writeLine("from __future__ import annotations");
  writer.blankLine();

  const orderedModels = orderModelsByInheritance(spec.models);
  const modelMap = new Map(orderedModels.map(model => [ model.name, model ]));

  const hasDataclass = orderedModels.some(model => model.pythonKind === "dataclass");
  const hasTypedDict = orderedModels.some(model => model.pythonKind === "typedDict");
  const hasOptionalTypedDictProperty = orderedModels.some(model =>
  {
    if (model.pythonKind !== "typedDict")
    {
      return false;
    }
    const baseModel = model.baseModelName !== undefined ? modelMap.get(model.baseModelName) : undefined;
    const properties = baseModel !== undefined && baseModel.pythonKind === "typedDict"
      ? getOwnModelProperties(model, modelMap)
      : getFlattenedProperties(model, modelMap);
    return properties.some(property => property.optional === true);
  });

  if (hasDataclass === true)
  {
    writer.writeLine("from dataclasses import dataclass");
  }
  if (spec.enums.length > 0)
  {
    writer.writeLine("from enum import StrEnum");
  }

  const typingImports = new Set<string>();
  if (hasTypedDict === true)
  {
    typingImports.add("TypedDict");
  }
  if (hasOptionalTypedDictProperty === true)
  {
    typingImports.add("NotRequired");
  }

  function inspectPythonTypingImports(type: SdkType): void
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
          inspectPythonTypingImports(type.elementType);
        }
        break;
      case "literal":
        typingImports.add("Literal");
        break;
      case "union":
      {
        const variants = type.unionTypes ?? [];
        if (variants.length > 0 && variants.every(variant => variant.kind === "literal") === true)
        {
          typingImports.add("Literal");
        }
        else
        {
          typingImports.add("Union");
          for (const variant of variants)
          {
            inspectPythonTypingImports(variant);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  for (const sdkUnion of spec.unions)
  {
    if (sdkUnion.variants.length > 0 && sdkUnion.variants.every(variant => variant.kind === "literal") === true)
    {
      typingImports.add("Literal");
    }
    else
    {
      typingImports.add("Union");
      for (const variant of sdkUnion.variants)
      {
        inspectPythonTypingImports(variant);
      }
    }
  }
  for (const model of orderedModels)
  {
    const properties = getFlattenedProperties(model, modelMap);
    for (const property of properties)
    {
      if (model.pythonKind === "dataclass" && property.optional === true)
      {
        typingImports.add("Optional");
      }
      inspectPythonTypingImports(property.type);
    }
  }

  if (typingImports.size > 0)
  {
    writer.writeLine(`from typing import ${Array.from(typingImports).sort().join(", ")}`);
  }

  const referencedOpenApiModels = collectReferencedOpenApiModels(spec);
  if (referencedOpenApiModels.length > 0 && spec.openApiSource !== undefined)
  {
    writer.blankLine();
    writer.writeLine(`from ${spec.openApiSource.pyImportModule} import ${referencedOpenApiModels.join(", ")}`);
  }

  writer.blankLine();
  writer.blankLine();

  for (const sdkEnum of spec.enums)
  {
    writePythonEnum(sdkEnum, writer);
  }

  for (const sdkUnion of spec.unions)
  {
    writePythonUnion(sdkUnion, writer);
  }

  for (const model of orderedModels)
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

  const publicExports: string[] = [
    ...spec.enums.filter(sdkEnum => sdkEnum.isInternal === false).map(sdkEnum => sdkEnum.name),
    ...spec.unions.filter(sdkUnion => sdkUnion.isInternal === false).map(sdkUnion => sdkUnion.name),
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

  return writer.toString();
}
