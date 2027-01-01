import Ajv, { ErrorObject, Schema } from "ajv";
import addFormats from "ajv-formats";

import { ServiceError } from "../../app.exceptions";
import {
  GENERATION_PARAMETER_ROLE_CONSTRAINTS,
  GENERATION_PARAMETER_ROLES,
  GENERATION_PARAMETER_ROLES_SET,
  GenerationParameterRole
} from "../../generated/generationParameterRoles";
import { deepCopy, isPlainRecord } from "../../utils";
import { parametersChecker } from "./parametersChecker";


type Json = Record<string, any>;

const jsonSchemaUrl = "http://json-schema.org/draft-07/schema#";
const reUseAjv = Math.random() > 1;

export function computeAjv(useDefaults?: boolean): Ajv
{
  let ajv: Ajv | undefined;
  return (() =>
  {
    if (ajv === undefined || reUseAjv === false)
    {
      ajv = new Ajv({ strict: true, useDefaults });
      addFormats(ajv);
    }
    return ajv;
  })();
}

export function computeDefaultValueFromSchema(schema: Json): Json
{
  const defaultValue: Json = {};
  const validate = computeAjv(true).compile(schema);

  function prefillObjectStructures(schema: Schema, target: Record<string, any>): void
  {
    if (!schema || typeof schema !== "object")
    {
      return;
    }

    const properties = (schema as any).properties;
    if (!properties || typeof properties !== "object")
    {
      return;
    }

    for (const [ key, propSchema ] of Object.entries<any>(properties))
    {
      if (propSchema.type === "object" && propSchema.properties)
      {
        if (!target[key] || typeof target[key] !== "object")
        {
          target[key] = {};
        }
        prefillObjectStructures(propSchema, target[key]);
      }
    }
  }

  prefillObjectStructures(schema, defaultValue);
  validate(defaultValue);
  return defaultValue;
}

export function validateSchema(ajv: Ajv, schema: Json, object: Json): void
{
  const result = ajv.validate(schema, object);
  if (result !== true)
  {
    throw new Error(computeReason(ajv.errors![0]));
  }
}

export function validateJsonSchema(ajv: Ajv, schemaObject: Json): void
{
  const validate = ajv.getSchema(jsonSchemaUrl);
  if (validate === undefined)
  {
    throw new Error(`Cannot access to the JSON schema with URL '${jsonSchemaUrl}'`);
  }
  try
  {
    // ajv.validateSchema(schemaObject, true);
    ajv.compile(schemaObject);
  }
  catch (error)
  {
    if (error instanceof Error && error.message.startsWith("strict mode: unknown keyword:") === true)
    {
      throw error;
    }
  }
  if (validate(schemaObject) !== true)
  {
    throw new Error(computeReason(validate.errors![0]));
  }
}

export function addJsonSchemaAdditionalProperties(schema: Json): void
{
  if (schema.additionalProperties === undefined)
  {
    schema.additionalProperties = false;
  }
  if (schema.properties !== undefined)
  {
    const properties = Object.values(schema.properties);
    for (const property of properties)
    {
      const jsonProperty = property as Json;
      if (jsonProperty.type === "object" && jsonProperty.oneOf === undefined)
      {
        addJsonSchemaAdditionalProperties(jsonProperty);
      }
    }
  }
}

function computeReason(errorObject: ErrorObject): string
{
  if (errorObject.keyword === "required" || errorObject.keyword === "type")
  {
    return `the entity at '${errorObject.instancePath === "" ? "/" : errorObject.instancePath}' ${errorObject.message}`;
  }
  else if (errorObject.keyword === "additionalProperties")
  {
    return `the entity at '${errorObject.instancePath === "" ? "/" : errorObject.instancePath}' should not have the '${errorObject.params.additionalProperty}' property`;
  }
  else
  {
    return `the '${errorObject.keyword}' property '${errorObject.instancePath}' ${errorObject.message}`;
  }
}

export type UIProperty =
  {
    property: string;
    ui: Record<string, any>;
    propertySchema?: Record<string, any>;
  };

export const perWidgetSupportedTypes: Record<string, string[]> =
  {
    // Picteus entity pickers
    image: [ "string", "array" ],
    collection: [ "number", "array" ],
    repository: [ "string", "array" ],
    tag: [ "string", "array" ],

    // Picteus custom pickers
    directory: [ "string" ],
    file: [ "string" ],

    // Generation-specific widgets
    aspectRatio: [ "string" ],

    // Standard & theme widgets
    radio: [ "string", "number", "integer", "boolean" ],
    segmented: [ "string", "number", "integer", "boolean" ],
    checkboxes: [ "array" ],
    checkbox: [ "boolean" ],
    switch: [ "boolean" ],
    range: [ "integer", "number" ],
    updown: [ "integer", "number" ],
    rating: [ "integer", "number" ],
    textarea: [ "string" ],
    password: [ "string" ],
    color: [ "string" ],
    select: [ "string", "number", "integer", "boolean", "array" ],
    date: [ "string" ],
    "alt-date": [ "string" ],
    "date-time": [ "string" ],
    datetime: [ "string" ],
    "alt-datetime": [ "string" ],
    hidden: [ "string", "number", "integer", "boolean", "array", "object" ]
  };

export type SemanticsProperty =
  {
    property: string;
    semantics: Record<string, any>;
    propertySchema?: Record<string, any>;
    isRequired?: boolean;
  };

const uiPropertyName = "ui";
const semanticsPropertyName = "semantics";

function stripNamedSchemaProperties(
  parameters: Record<string, any>,
  targetPropertyName: string
): Array<{ property: string; value: Record<string, any>; propertySchema?: Record<string, any>; isRequired?: boolean }>
{
  const extracted: Array<{
    property: string;
    value: Record<string, any>;
    propertySchema?: Record<string, any>;
    isRequired?: boolean
  }> = [];
  if (parameters === null || typeof parameters !== "object")
  {
    return extracted;
  }

  function traverse(schemaNode: unknown, pathPrefix: string, isRequired: boolean = false): void
  {
    if (isPlainRecord(schemaNode) === false)
    {
      return;
    }

    const node = schemaNode as Record<string, any>;

    if (pathPrefix.length > 0 && targetPropertyName in node)
    {
      const extractedValue = node[targetPropertyName];
      delete node[targetPropertyName];
      if (extractedValue !== undefined)
      {
        extracted.push({ property: pathPrefix, value: extractedValue, propertySchema: node, isRequired });
      }
    }

    if (isPlainRecord(node.properties) === true)
    {
      const requiredPropertyNames = Array.isArray(node.required) === true ? new Set<string>(node.required.filter((entry): entry is string => typeof entry === "string")) : undefined;
      for (const propertyName of Object.keys(node.properties))
      {
        const currentPath = pathPrefix.length > 0 ? `${pathPrefix}.${propertyName}` : propertyName;
        traverse(node.properties[propertyName], currentPath, requiredPropertyNames?.has(propertyName) === true);
      }
    }

    if (node.items !== null && typeof node.items === "object")
    {
      if (Array.isArray(node.items) === true)
      {
        for (let index = 0; index < node.items.length; index++)
        {
          traverse(node.items[index], `${pathPrefix}[${index}]`);
        }
      }
      else if (Array.isArray(node.items) === false)
      {
        traverse(node.items, `${pathPrefix}.items`);
      }
    }

    for (const unionKey of [ "allOf", "anyOf", "oneOf" ])
    {
      if (Array.isArray(node[unionKey]) === true)
      {
        for (let index = 0; index < node[unionKey].length; index++)
        {
          traverse(node[unionKey][index], `${pathPrefix}.${unionKey}[${index}]`);
        }
      }
    }

    for (const defsKey of [ "definitions", "$defs" ])
    {
      if (isPlainRecord(node[defsKey]) === true)
      {
        for (const defName of Object.keys(node[defsKey]))
        {
          traverse(node[defsKey][defName], `${pathPrefix}.${defsKey}.${defName}`);
        }
      }
    }
  }

  traverse(parameters, "");
  return extracted;
}

export function stripAndExtractParametersUiProperties(parameters: Record<string, any>): UIProperty[]
{
  return stripNamedSchemaProperties(parameters, uiPropertyName).map(entry => ({
    property: entry.property,
    ui: entry.value,
    propertySchema: entry.propertySchema
  }));
}

export function stripAndExtractParametersSemanticsProperties(parameters: Record<string, any>): SemanticsProperty[]
{
  return stripNamedSchemaProperties(parameters, semanticsPropertyName).map(entry => ({
    property: entry.property,
    semantics: entry.value,
    propertySchema: entry.propertySchema,
    isRequired: entry.isRequired
  }));
}

function checkSchemaValuesForRole<TValue extends number | string>(
  propertyPath: string,
  role: GenerationParameterRole,
  propertySchema: Record<string, any>,
  valueType: "number" | "string",
  isValid: (value: TValue) => boolean,
  formatReason: (source: "default" | "enum value", value: TValue) => string
): void
{
  if (typeof propertySchema.default === valueType && isValid(propertySchema.default as TValue) === false)
  {
    parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, formatReason("default", propertySchema.default as TValue));
  }
  if (Array.isArray(propertySchema.enum) === true)
  {
    for (const enumValue of propertySchema.enum)
    {
      if (typeof enumValue === valueType && isValid(enumValue as TValue) === false)
      {
        parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, formatReason("enum value", enumValue as TValue));
      }
    }
  }
}

function checkRoleConstraints(propertyPath: string, role: GenerationParameterRole, propertySchema: Record<string, any>, isRequired: boolean = false): void
{
  const constraint = GENERATION_PARAMETER_ROLE_CONSTRAINTS[role];
  const rawType = propertySchema.type;
  const normalizedTypes = rawType === undefined ? [] : (Array.isArray(rawType) ? rawType : [ rawType ]).filter((aType: string) => aType !== "null").map((aType: string) => (aType === "float" || aType === "double") ? "number" : aType);
  const isCompatible = normalizedTypes.length > 0 && normalizedTypes.every((aType: string) => aType === constraint.type || (aType === "integer" && constraint.type === "number"));
  if (isCompatible === false)
  {
    parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, `the role '${role}' is not compatible with property type '${rawType}'. Expected type: '${constraint.type}'`);
  }

  if (role === GenerationParameterRole.Prompt && isRequired === true && (typeof propertySchema.minLength !== "number" || propertySchema.minLength < 1))
  {
    parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, `a required property with role '${role}' must declare a 'minLength' of at least 1`);
  }

  if (constraint.minimum !== undefined)
  {
    const minimum = constraint.minimum;
    if (typeof propertySchema.minimum === "number" && propertySchema.minimum < minimum)
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, `the schema minimum (${propertySchema.minimum}) must be at least ${minimum} for role '${role}'`);
    }
    checkSchemaValuesForRole<number>(propertyPath, role, propertySchema, "number", value => value >= minimum, (source, value) => `the schema ${source} (${value}) must be at least ${minimum} for role '${role}'`);
  }

  if (constraint.exclusiveMinimum !== undefined)
  {
    const exclusiveMinimum = constraint.exclusiveMinimum;
    if (typeof propertySchema.minimum === "number" && propertySchema.minimum <= exclusiveMinimum)
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, `the schema minimum (${propertySchema.minimum}) must be greater than ${exclusiveMinimum} for role '${role}'`);
    }
    if (typeof propertySchema.exclusiveMinimum === "number" && propertySchema.exclusiveMinimum < exclusiveMinimum)
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${propertyPath}'`, role, `the schema exclusiveMinimum (${propertySchema.exclusiveMinimum}) must be at least ${exclusiveMinimum} for role '${role}'`);
    }
    checkSchemaValuesForRole<number>(propertyPath, role, propertySchema, "number", value => value > exclusiveMinimum, (source, value) => `the schema ${source} (${value}) must be greater than ${exclusiveMinimum} for role '${role}'`);
  }

  if (constraint.pattern !== undefined)
  {
    const pattern = constraint.pattern;
    const patternRegExp = new RegExp(pattern);
    checkSchemaValuesForRole<string>(propertyPath, role, propertySchema, "string", value => patternRegExp.test(value), (source, value) => `the schema ${source} '${value}' does not match pattern '${pattern}' for role '${role}'`);
  }
}

export function checkUiProperties(uiProperties: UIProperty[]): void
{
  for (const uiProperty of uiProperties)
  {
    const ui = uiProperty.ui;
    if (ui === null || typeof ui !== "object" || Array.isArray(ui) === true)
    {
      parametersChecker.throwBadParameter(`ui on '${uiProperty.property}'`, ui, "it must be an object");
    }
    for (const property in ui)
    {
      switch (property)
      {
        case "widget":
        {
          const widget = ui.widget;
          if (typeof widget !== "string")
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.widget on '${uiProperty.property}'`, widget, "it must be a string");
          }
          const supportedTypes = perWidgetSupportedTypes[widget];
          if (supportedTypes === undefined)
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.widget on '${uiProperty.property}'`, widget, `the widget '${widget}' is not supported`);
          }
          const propertySchema = uiProperty.propertySchema;
          if (propertySchema !== undefined && propertySchema.type !== undefined)
          {
            const rawType = propertySchema.type;
            const normalizedTypes = (Array.isArray(rawType) ? rawType : [ rawType ]).filter((aType: string) => aType !== "null").map((aType: string) => (aType === "float" || aType === "double") ? "number" : aType);
            const isCompatible = normalizedTypes.some((aType: string) => supportedTypes.includes(aType) || (aType === "integer" && supportedTypes.includes("number")));
            if (normalizedTypes.length > 0 && isCompatible === false)
            {
              parametersChecker.throwBadParameter(
                `${uiPropertyName}.widget on '${uiProperty.property}'`,
                widget,
                `the widget '${widget}' is not compatible with property type '${rawType}'. Expected type(s): [${supportedTypes.join(", ")}]`
              );
            }
          }
          break;
        }
        case "inline":
        {
          const inline = ui.inline;
          if (typeof inline !== "boolean")
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.inline on '${uiProperty.property}'`, inline, "it must be a boolean");
          }
          break;
        }
        case "gridCols":
        {
          const gridCols = ui.gridCols;
          if (typeof gridCols !== "number" || Number.isInteger(gridCols) === false || gridCols < 1)
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.gridCols on '${uiProperty.property}'`, gridCols, "it must be a positive integer");
          }
          const propertySchema = uiProperty.propertySchema;
          if (propertySchema !== undefined && propertySchema.type !== undefined)
          {
            const rawType = propertySchema.type;
            const normalizedTypes = (Array.isArray(rawType) ? rawType : [ rawType ]).filter((aType: string) => aType !== "null");
            if (normalizedTypes.length > 0 && normalizedTypes.includes("object") === false)
            {
              parametersChecker.throwBadParameter(`${uiPropertyName}.gridCols on '${uiProperty.property}'`, gridCols, `the 'gridCols' option is only supported on 'object' properties, not '${rawType}'`);
            }
          }
          break;
        }
        default:
          parametersChecker.throwBadParameter(uiPropertyName, property, "this property is not supported");
      }
    }
  }
}

export function checkSemanticsProperties(semanticsProperties: SemanticsProperty[]): void
{
  for (const semanticsProperty of semanticsProperties)
  {
    const semantics = semanticsProperty.semantics;
    if (semantics === null || typeof semantics !== "object" || Array.isArray(semantics) === true)
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName} on '${semanticsProperty.property}'`, semantics, "it must be an object");
    }
    for (const property in semantics)
    {
      if (property !== "role")
      {
        parametersChecker.throwBadParameter(semanticsPropertyName, property, "this property is not supported");
      }
    }
    const role = semantics.role;
    if (typeof role !== "string")
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${semanticsProperty.property}'`, role, "it must be a string");
    }
    if (GENERATION_PARAMETER_ROLES_SET.has(role) === false)
    {
      parametersChecker.throwBadParameter(`${semanticsPropertyName}.role on '${semanticsProperty.property}'`, role, `the role '${role}' is not supported. Expected one of: [${GENERATION_PARAMETER_ROLES.join(", ")}]`);
    }
    if (semanticsProperty.propertySchema !== undefined)
    {
      checkRoleConstraints(semanticsProperty.property, role as GenerationParameterRole, semanticsProperty.propertySchema, semanticsProperty.isRequired);
    }
  }
}

export interface PrepareAndValidateJsonSchemaOptions
{

  readonly ajv?: Ajv;

  readonly forbidAdditionalProperties?: boolean;

}

export function prepareAndValidateJsonSchema(schema: Json, options: PrepareAndValidateJsonSchemaOptions = {}): Json
{
  const strippedSchema = deepCopy(schema);
  const uiProperties = stripAndExtractParametersUiProperties(strippedSchema);
  const semanticsProperties = stripAndExtractParametersSemanticsProperties(strippedSchema);
  if (options.forbidAdditionalProperties === true)
  {
    addJsonSchemaAdditionalProperties(strippedSchema);
  }
  validateJsonSchema(options.ajv ?? computeAjv(), strippedSchema);
  checkUiProperties(uiProperties);
  checkSemanticsProperties(semanticsProperties);
  return strippedSchema;
}

export function validateParametersJsonSchema(schema: Json, parameterName: string = "parameters"): void
{
  if (typeof schema !== "object" || schema === null || Array.isArray(schema) === true || (schema as Record<string, unknown>).type !== "object")
  {
    parametersChecker.throwBadParameter(parameterName, undefined, "its root JSON Schema must declare type 'object'");
  }
  try
  {
    prepareAndValidateJsonSchema(schema, { forbidAdditionalProperties: true });
  }
  catch (error: unknown)
  {
    if (error instanceof ServiceError)
    {
      throw error;
    }
    parametersChecker.throwBadParameter(parameterName, undefined, `its JSON Schema is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function findFirstParameterNameByRole(schema: Json, role: GenerationParameterRole): string | undefined
{
  const properties = schema.properties;
  if (isPlainRecord(properties) === false)
  {
    return undefined;
  }
  for (const [ propertyName, propertySchema ] of Object.entries(properties))
  {
    if (isPlainRecord(propertySchema) === false)
    {
      continue;
    }
    const semantics = propertySchema[semanticsPropertyName];
    if (isPlainRecord(semantics) === true && semantics.role === role)
    {
      return propertyName;
    }
  }
  return undefined;
}
