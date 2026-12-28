import { isTemplateDeclaration, Model, Program, Type, Union } from "@typespec/compiler";

import {
  classifyScalarType,
  DocumentationType,
  EnumMemberSpec,
  extractDocumentation,
  extractEnumMembers,
  extractLiteralType,
  isArrayModelType,
  isRecordModelType,
  resolvePicteusNamespace
} from "../common.js";
import {
  getOpenApiSource,
  getPythonKind,
  isBackEndWire,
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
  readonly isBackEndWire?: boolean;
  readonly isRecordAlias?: boolean;
  readonly properties: SdkProperty[];

}

export type SdkEnumMember = EnumMemberSpec;

export interface SdkEnum extends DocumentationType
{

  readonly name: string;
  readonly isInternal: boolean;
  readonly isBackEndWire?: boolean;
  readonly members: SdkEnumMember[];

}

export interface SdkUnion extends DocumentationType
{

  readonly name: string;
  readonly isInternal: boolean;
  readonly isBackEndWire?: boolean;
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

function resolveUnionVariants(program: Program, unionType: Union): SdkType[]
{
  return Array.from(unionType.variants.values(), variant => resolveSdkType(program, variant.type));
}

function resolveSdkType(program: Program, type: Type): SdkType
{
  const literalType = extractLiteralType(type);
  if (literalType !== undefined)
  {
    return literalType;
  }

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
    case "Enum":
      return { kind: "enum", name: type.name };
    case "Model":
    {
      if (isArrayModelType(type) === true)
      {
        return {
          kind: "array",
          name: "Array",
          elementType: resolveSdkType(program, type.indexer.value)
        };
      }
      if (isRecordModelType(type) === true)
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
      const unionTypes = resolveUnionVariants(program, type);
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

function isRecordAliasModel(model: Model): boolean
{
  return model.properties.size === 0
    && model.indexer !== undefined
    && (model.baseModel?.name === "Record" || model.sourceModel?.name === "Record");
}

function getModelProperties(program: Program, model: Model): SdkProperty[]
{
  const properties: SdkProperty[] = [];
  for (const [ propertyName, property ] of model.properties)
  {
    properties.push(
      {
        name: propertyName,
        ...extractDocumentation(program, property),
        optional: property.optional,
        type: resolveSdkType(program, property.type)
      }
    );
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
    enums.push(
      {
        name: enumName,
        ...extractDocumentation(program, enumType),
        isInternal: isInternal(program, enumType),
        isBackEndWire: isBackEndWire(program, enumType),
        members: extractEnumMembers(program, enumType)
      }
    );
  }

  for (const [ unionName, unionType ] of sdkNamespace.unions)
  {
    unions.push(
      {
        name: unionName,
        ...extractDocumentation(program, unionType),
        isInternal: isInternal(program, unionType),
        isBackEndWire: isBackEndWire(program, unionType),
        variants: resolveUnionVariants(program, unionType)
      }
    );
  }

  for (const [ modelName, model ] of sdkNamespace.models)
  {
    if (isTemplateDeclaration(model) === true)
    {
      continue;
    }
    if (isOpenApiModel(program, model) === true)
    {
      openApiModels.push(modelName);
      continue;
    }

    if (isRecordAliasModel(model) === true)
    {
      models.push(
        {
          name: modelName,
          ...extractDocumentation(program, model),
          pythonKind: "typedDict",
          isInternal: isInternal(program, model),
          isBackEndWire: isBackEndWire(program, model),
          isRecordAlias: true,
          properties: []
        }
      );
      continue;
    }

    models.push(
      {
        name: modelName,
        ...extractDocumentation(program, model),
        baseModelName: model.baseModel?.name,
        pythonKind: getPythonKind(program, model) ?? "typedDict",
        isInternal: isInternal(program, model),
        isBackEndWire: isBackEndWire(program, model),
        properties: getModelProperties(program, model)
      }
    );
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
