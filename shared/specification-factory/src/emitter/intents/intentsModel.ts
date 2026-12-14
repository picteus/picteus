import {
  getDoc,
  getFormat,
  getMaxItems,
  getMaxLength,
  getMaxValue,
  getMinItems,
  getMinLength,
  getMinValue,
  getPattern,
  getSummary,
  Model,
  Namespace,
  Program,
  Type
} from "@typespec/compiler";
import {
  classifyScalarType,
  DocumentationType,
  EnumMemberSpec,
  extractDocumentation,
  extractEnumMembers,
  resolvePicteusNamespace
} from "../common.js";
import { getIntentAudience, IntentAudience, isIntent } from "./decorators.js";


export const INTENT_TOKEN = "Intent";


export interface IntentType
{
  readonly kind: "string" | "number" | "boolean" | "bytes" | "enum" | "model" | "array" | "record" | "union" | "literal";
  readonly name: string;
  readonly literalValue?: string | number | boolean;
  readonly elementType?: IntentType;
  readonly unionTypes?: IntentType[];
}

export interface IntentProperty extends DocumentationType
{
  readonly name: string;
  readonly format?: string;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minValue?: number;
  readonly maxValue?: number;
  readonly pattern?: string;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly optional: boolean;
  readonly type: IntentType;
}

export interface IntentModel extends DocumentationType
{
  readonly name: string;
  readonly baseModelName?: string;
  readonly audience?: IntentAudience;
  readonly isIntent?: boolean;
  readonly properties: IntentProperty[];
}

export type IntentEnumMember = EnumMemberSpec;

export interface IntentEnum extends DocumentationType
{
  readonly name: string;
  readonly members: IntentEnumMember[];
}

export interface IntentUnion extends DocumentationType
{
  readonly name: string;
  readonly variants: IntentType[];
}

export interface IntentSpec
{
  readonly namespaceSummary?: string;
  readonly namespaceDoc?: string;
  readonly frontEndIntentDocumentation?: DocumentationType;
  readonly backEndIntentDocumentation?: DocumentationType;
  readonly models: IntentModel[];
  readonly enums: IntentEnum[];
  readonly unions: IntentUnion[];
}

function resolveIntentType(type: Type): IntentType
{
  switch (type.kind)
  {
    case "Scalar":
    {
      const scalarKind = classifyScalarType(type.name);
      if (scalarKind === "bytes")
      {
        return { kind: "bytes", name: "bytes" };
      }
      if (scalarKind === "string")
      {
        return { kind: "string", name: "string" };
      }
      if (scalarKind === "boolean")
      {
        return { kind: "boolean", name: "boolean" };
      }
      if (scalarKind === "record")
      {
        return { kind: "record", name: "Record" };
      }
      if (scalarKind === "int")
      {
        return { kind: "number", name: "int" };
      }
      if (scalarKind === "float")
      {
        return { kind: "number", name: "float" };
      }
      throw new Error(`Unsupported scalar type in intent specification: ${type.name}.`);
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
      if (type.name === "Array" && type.indexer)
      {
        return {
          kind: "array",
          name: "Array",
          elementType: resolveIntentType(type.indexer.value)
        };
      }
      if (type.name === "Record" || type.name === "RecordUnknown")
      {
        return { kind: "record", name: "Record" };
      }
      return { kind: "model", name: type.name };
    case "Union":
    {
      const unionTypes: IntentType[] = [];
      for (const variant of type.variants.values())
      {
        unionTypes.push(resolveIntentType(variant.type));
      }
      return { kind: "union", name: unionTypes.map((unionType) => unionType.name).join(" | "), unionTypes };
    }
    default:
      throw new Error(`Unsupported TypeSpec type in intent specification: ${type.kind}.`);
  }
}

function getModelProperties(program: Program, model: Model): IntentProperty[]
{
  const properties: IntentProperty[] = [];
  for (const [ propertyName, property ] of model.properties)
  {
    const propertyDefinition: {
      name: string;
      summary?: string;
      doc?: string;
      format?: string;
      minLength?: number;
      maxLength?: number;
      minValue?: number;
      maxValue?: number;
      pattern?: string;
      minItems?: number;
      maxItems?: number;
      optional: boolean;
      type: IntentType;
    } = {
      name: propertyName,
      ...extractDocumentation(program, property),
      optional: property.optional,
      type: resolveIntentType(property.type)
    };

    const format = getFormat(program, property);
    if (format !== undefined)
    {
      propertyDefinition.format = format;
    }
    const minLength = getMinLength(program, property);
    if (minLength !== undefined)
    {
      propertyDefinition.minLength = minLength;
    }
    const maxLength = getMaxLength(program, property);
    if (maxLength !== undefined)
    {
      propertyDefinition.maxLength = maxLength;
    }
    const minValue = getMinValue(program, property);
    if (minValue !== undefined)
    {
      propertyDefinition.minValue = minValue;
    }
    const maxValue = getMaxValue(program, property);
    if (maxValue !== undefined)
    {
      propertyDefinition.maxValue = maxValue;
    }
    const pattern = getPattern(program, property);
    if (pattern !== undefined)
    {
      propertyDefinition.pattern = pattern;
    }
    const minItems = getMinItems(program, property);
    if (minItems !== undefined)
    {
      propertyDefinition.minItems = minItems;
    }
    const maxItems = getMaxItems(program, property);
    if (maxItems !== undefined)
    {
      propertyDefinition.maxItems = maxItems;
    }

    properties.push(propertyDefinition);
  }
  return properties;
}

export function extractTypeSpecIntents(program: Program): IntentSpec
{
  const namespace = resolvePicteusNamespace(program, "Intents");
  const models: IntentModel[] = [];
  const enums: IntentEnum[] = [];
  const unions: IntentUnion[] = [];

  for (const [ modelName, model ] of namespace.models)
  {
    models.push(
      {
        name: modelName,
        ...extractDocumentation(program, model),
        baseModelName: model.baseModel?.name,
        audience: getIntentAudience(program, model),
        isIntent: isIntent(program, model),
        properties: getModelProperties(program, model)
      }
    );
  }

  for (const [ enumName, enumType ] of namespace.enums)
  {
    enums.push({
      name: enumName,
      ...extractDocumentation(program, enumType),
      members: extractEnumMembers(program, enumType)
    });
  }

  for (const [ unionName, unionType ] of namespace.unions)
  {
    if (unionName === "FrontIntent" || unionName === "BackIntent" || unionName === "Intent")
    {
      throw new Error(`The ${unionName} union is generated from @frontEndIntent and @backEndIntent decorators; remove its TypeSpec declaration.`);
    }
    const variants: IntentType[] = [];
    for (const variant of unionType.variants.values())
    {
      variants.push(resolveIntentType(variant.type));
    }
    unions.push({
      name: unionName,
      ...extractDocumentation(program, unionType),
      variants
    });
  }

  return {
    namespaceSummary: getSummary(program, namespace),
    namespaceDoc: getDoc(program, namespace),
    frontEndIntentDocumentation: getIntentAudienceDocumentation(program, namespace, "frontEndIntent"),
    backEndIntentDocumentation: getIntentAudienceDocumentation(program, namespace, "backEndIntent"),
    models,
    enums,
    unions
  };
}

function getIntentAudienceDocumentation(
  program: Program,
  namespace: Namespace,
  decoratorName: "frontEndIntent" | "backEndIntent"
): DocumentationType
{
  const decorator = namespace.decoratorDeclarations.get(decoratorName);
  if (!decorator)
  {
    throw new Error(`Could not locate the @${decoratorName} decorator declaration.`);
  }

  const comment = decorator.node?.docs
    ?.map((docComment) => docComment.content.map((content) => content.text).join(""))
    .join("\n\n")
    .trim();

  return {
    summary: getSummary(program, decorator),
    doc: getDoc(program, decorator) ?? comment
  };
}
