import { Model, Program, Type } from "@typespec/compiler";

import {
  classifyScalarType,
  DocumentationType,
  EnumMemberSpec,
  extractDocumentation,
  extractEnumMembers,
  resolvePicteusNamespace
} from "../common.js";
import {
  getOpenApiSource,
  getPythonKind,
  isInternal,
  isOpenApiModel,
  OpenApiSourceMetadata,
  PythonModelKind
} from "./decorators.js";


export type SdkTypeKind =
  | "string"
  | "int"
  | "number"
  | "boolean"
  | "unknown"
  | "enum"
  | "model"
  | "openApiModel"
  | "namedUnion"
  | "array"
  | "record"
  | "union"
  | "literal";

export interface SdkType
{

  readonly kind: SdkTypeKind;
  readonly name: string;
  readonly literalValue?: string | number | boolean;
  readonly elementType?: SdkType;
  readonly unionTypes?: SdkType[];

}

export interface SdkProperty extends DocumentationType
{

  readonly name: string;
  readonly optional: boolean;
  readonly type: SdkType;

}

export interface SdkModel extends DocumentationType
{

  readonly name: string;
  readonly baseModelName?: string;
  readonly pythonKind: PythonModelKind;
  readonly isInternal: boolean;
  readonly properties: SdkProperty[];

}

export type SdkEnumMember = EnumMemberSpec;

export interface SdkEnum extends DocumentationType
{

  readonly name: string;
  readonly isInternal: boolean;
  readonly members: SdkEnumMember[];

}

export interface SdkUnion extends DocumentationType
{

  readonly name: string;
  readonly isInternal: boolean;
  readonly variants: SdkType[];

}

export interface SdkSpec
{

  readonly namespaceSummary?: string;
  readonly namespaceDoc?: string;
  readonly openApiSource?: OpenApiSourceMetadata;
  readonly openApiModels: string[];
  readonly enums: SdkEnum[];
  readonly unions: SdkUnion[];
  readonly models: SdkModel[];

}

function resolveSdkType(program: Program, type: Type): SdkType
{
  switch (type.kind)
  {
    case "Scalar":
    {
      const scalarKind = classifyScalarType(type.name);
      if (scalarKind === "string")
      {
        return { kind: "string", name: "string" };
      }
      if (scalarKind === "boolean")
      {
        return { kind: "boolean", name: "boolean" };
      }
      if (scalarKind === "int")
      {
        return { kind: "int", name: "int" };
      }
      if (scalarKind === "float")
      {
        return { kind: "number", name: "number" };
      }
      throw new Error(`Unsupported scalar type in SDK specification: ${type.name}.`);
    }
    case "Intrinsic":
    {
      if (type.name === "unknown")
      {
        return { kind: "unknown", name: "unknown" };
      }
      throw new Error(`Unsupported intrinsic type in SDK specification: ${type.name}.`);
    }
    case "String":
      return { kind: "literal", name: JSON.stringify(type.value), literalValue: type.value };
    case "Number":
      return { kind: "literal", name: String(type.value), literalValue: type.value };
    case "Boolean":
      return { kind: "literal", name: String(type.value), literalValue: type.value };
    case "Enum":
      return { kind: "enum", name: type.name };
    case "EnumMember":
    {
      const value = typeof type.value === "string" ? type.value : (typeof type.value === "number" ? type.value : type.name);
      return { kind: "literal", name: JSON.stringify(value), literalValue: value };
    }
    case "Model":
    {
      if (type.name === "Array" && type.indexer !== undefined)
      {
        return {
          kind: "array",
          name: "Array",
          elementType: resolveSdkType(program, type.indexer.value)
        };
      }
      if (type.name === "Record" || type.name === "RecordUnknown")
      {
        return { kind: "record", name: "Record" };
      }
      if (isOpenApiModel(program, type) === true)
      {
        return { kind: "openApiModel", name: type.name };
      }
      return { kind: "model", name: type.name };
    }
    case "Union":
    {
      if (type.name !== undefined && type.name.length > 0)
      {
        return { kind: "namedUnion", name: type.name };
      }
      const unionTypes: SdkType[] = [];
      for (const variant of type.variants.values())
      {
        unionTypes.push(resolveSdkType(program, variant.type));
      }
      return {
        kind: "union",
        name: unionTypes.map(unionType => unionType.name).join(" | "),
        unionTypes
      };
    }
    default:
      throw new Error(`Unsupported TypeSpec type in SDK specification: ${type.kind}.`);
  }
}

function getModelProperties(program: Program, model: Model): SdkProperty[]
{
  const properties: SdkProperty[] = [];
  for (const [ propertyName, property ] of model.properties)
  {
    properties.push({
      name: propertyName,
      ...extractDocumentation(program, property),
      optional: property.optional,
      type: resolveSdkType(program, property.type)
    });
  }
  return properties;
}

export function extractTypeSpecSdk(program: Program): SdkSpec
{
  const sdkNamespace = resolvePicteusNamespace(program, "Sdk");
  const openApiSource = getOpenApiSource(program, sdkNamespace);
  const openApiModels: string[] = [];
  const enums: SdkEnum[] = [];
  const unions: SdkUnion[] = [];
  const models: SdkModel[] = [];

  for (const [ enumName, enumType ] of sdkNamespace.enums)
  {
    enums.push({
      name: enumName,
      ...extractDocumentation(program, enumType),
      isInternal: isInternal(program, enumType),
      members: extractEnumMembers(program, enumType)
    });
  }

  for (const [ unionName, unionType ] of sdkNamespace.unions)
  {
    const variants: SdkType[] = [];
    for (const variant of unionType.variants.values())
    {
      variants.push(resolveSdkType(program, variant.type));
    }
    unions.push({
      name: unionName,
      ...extractDocumentation(program, unionType),
      isInternal: isInternal(program, unionType),
      variants
    });
  }

  for (const [ modelName, model ] of sdkNamespace.models)
  {
    if (isOpenApiModel(program, model) === true)
    {
      openApiModels.push(modelName);
      continue;
    }

    models.push({
      name: modelName,
      ...extractDocumentation(program, model),
      baseModelName: model.baseModel?.name,
      pythonKind: getPythonKind(program, model) ?? "typedDict",
      isInternal: isInternal(program, model),
      properties: getModelProperties(program, model)
    });
  }

  if (openApiModels.length > 0 && openApiSource === undefined)
  {
    throw new Error("The Picteus.Sdk namespace declares @openApiModel types but is missing the @openApiSource decorator.");
  }

  const namespaceDocumentation = extractDocumentation(program, sdkNamespace);
  return {
    namespaceSummary: namespaceDocumentation.summary,
    namespaceDoc: namespaceDocumentation.doc,
    openApiSource,
    openApiModels,
    enums,
    unions,
    models
  };
}
