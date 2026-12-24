import Ajv, { ErrorObject, Schema } from "ajv";
import addFormats from "ajv-formats";

import { ServiceError } from "../../app.exceptions";
import { deepCopy } from "../../utils";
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
    checkboxes: [ "array" ],
    checkbox: [ "boolean" ],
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

const supportedUiRoles: readonly string[] = [ "prompt", "aspectRatio", "seed", "size", "quality" ];

const perRoleSupportedTypesMap: Partial<Record<string, readonly string[]>> =
  {
    seed: [ "integer" ]
  };

const uiPropertyName = "ui";

export function stripAndExtractParametersUiProperties(parameters: Record<string, any>): UIProperty[]
{
  const uis: UIProperty[] = [];
  if (parameters === null || typeof parameters !== "object")
  {
    return uis;
  }

  function traverse(schemaNode: unknown, pathPrefix: string): void
  {
    if (schemaNode === null || typeof schemaNode !== "object" || Array.isArray(schemaNode) === true)
    {
      return;
    }

    const node = schemaNode as Record<string, any>;

    if (pathPrefix.length > 0 && uiPropertyName in node)
    {
      const ui = node[uiPropertyName];
      delete node[uiPropertyName];
      if (ui !== undefined)
      {
        uis.push({ property: pathPrefix, ui, propertySchema: node });
      }
    }

    if (node.properties !== null && typeof node.properties === "object" && Array.isArray(node.properties) === false)
    {
      for (const propertyName of Object.keys(node.properties))
      {
        const currentPath = pathPrefix.length > 0 ? `${pathPrefix}.${propertyName}` : propertyName;
        traverse(node.properties[propertyName], currentPath);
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
      if (node[defsKey] !== null && typeof node[defsKey] === "object" && Array.isArray(node[defsKey]) === false)
      {
        for (const defName of Object.keys(node[defsKey]))
        {
          traverse(node[defsKey][defName], `${pathPrefix}.${defsKey}.${defName}`);
        }
      }
    }
  }

  traverse(parameters, "");
  return uis;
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
        case "role":
        {
          const role = ui.role;
          if (typeof role !== "string")
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.role on '${uiProperty.property}'`, role, "it must be a string");
          }
          if (supportedUiRoles.includes(role) === false)
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.role on '${uiProperty.property}'`, role, `the role '${role}' is not supported. Expected one of: [${supportedUiRoles.join(", ")}]`);
          }
          const supportedTypes = perRoleSupportedTypesMap[role];
          const propertySchema = uiProperty.propertySchema;
          if (supportedTypes !== undefined && propertySchema !== undefined)
          {
            const rawType = propertySchema.type;
            const normalizedTypes = rawType === undefined ? [] : (Array.isArray(rawType) ? rawType : [ rawType ]).filter((aType: string) => aType !== "null").map((aType: string) => (aType === "float" || aType === "double") ? "number" : aType);
            const isCompatible = normalizedTypes.length > 0 && normalizedTypes.every((aType: string) => supportedTypes.includes(aType));
            if (isCompatible === false)
            {
              parametersChecker.throwBadParameter(`${uiPropertyName}.role on '${uiProperty.property}'`, role, `the role '${role}' is not compatible with property type '${rawType}'. Expected type(s): [${supportedTypes.join(", ")}]`);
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

export interface PrepareAndValidateJsonSchemaOptions
{

  readonly ajv?: Ajv;

  readonly forbidAdditionalProperties?: boolean;

}

export function prepareAndValidateJsonSchema(schema: Json, options: PrepareAndValidateJsonSchemaOptions = {}): Json
{
  const strippedSchema = deepCopy(schema);
  const uiProperties = stripAndExtractParametersUiProperties(strippedSchema);
  if (options.forbidAdditionalProperties === true)
  {
    addJsonSchemaAdditionalProperties(strippedSchema);
  }
  validateJsonSchema(options.ajv ?? computeAjv(), strippedSchema);
  checkUiProperties(uiProperties);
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
