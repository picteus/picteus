import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { withTheme } from "@rjsf/core";
// TODO: upgrade to rjsf v6.8.0 and use the "@rjsf/mantine" module instead of "@aokiapp/rjsf-mantine-theme"
// import { Theme as MantineTheme } from "@rjsf/mantine";
import { Theme as MantineTheme } from "@aokiapp/rjsf-mantine-theme";
import validator from "@rjsf/validator-ajv8";
import { createSchemaUtils, getDefaultFormState, RegistryWidgetsType, RJSFSchema, UiSchema } from "@rjsf/utils";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/dropzone/styles.css";

import { GENERATION_PARAMETER_ROLES_SET, GenerationParameterRole } from "@picteus/shared-core";

import { JsonType } from "types";
import RepositoryWidget from "./widgets/RepositoryWidget.tsx";
import CollectionWidget from "./widgets/CollectionWidget.tsx";
import TagWidget from "./widgets/TagWidget.tsx";
import FilePickerWidget from "./widgets/FilePickerWidget.tsx";
import DirectoryPickerWidget from "./widgets/DirectoryPickerWidget.tsx";
import RangeWidget from "./widgets/RangeWidget.tsx";
import SelectWidget from "./widgets/SelectWidget.tsx";
import { ImagePickerWidget } from "./widgets/ImagePickerWidget.tsx";


type RsfjFormType = {
  initialFormData?: object;
  schema: RJSFSchema;
  uiSchema?: UiSchema;
  autoFocus?: boolean;
  onChange: (formData: object) => void;
  onValidationChange?: (isValid: boolean) => void;
};

const uiPropertyKeys = [ "ui", "ui.widget", "ui:widget" ] as const;

const RJSF_WIDGETS: RegistryWidgetsType =
  {
    repository: RepositoryWidget,
    collection: CollectionWidget,
    tag: TagWidget,
    image: ImagePickerWidget,
    file: FilePickerWidget,
    directory: DirectoryPickerWidget,
    range: RangeWidget,
    aspectRatio: SelectWidget,
    Select: SelectWidget
  };

const BUILTIN_RJSF_WIDGETS: ReadonlySet<string> = new Set<string>([
  "radio",
  "checkboxes",
  "checkbox",
  "updown",
  "rating",
  "textarea",
  "password",
  "color",
  "select",
  "date",
  "alt-date",
  "date-time",
  "datetime",
  "alt-datetime",
  "hidden",
  "text",
  "email",
  "uri",
  "data-url"
]);

function isSupportedRjsfWidget(widgetName: string): boolean
{
  return widgetName in RJSF_WIDGETS || BUILTIN_RJSF_WIDGETS.has(widgetName);
}

// We extract and delete UI configuration declared via nested "ui", dot-notated "ui.widget", or colon-notated "ui:widget"
function extractPropertyUi(childProperty: JsonType): JsonType
{
  let ui: JsonType = undefined;
  for (const uiPropertyKey of uiPropertyKeys)
  {
    const propertyValue = childProperty[uiPropertyKey];
    if (propertyValue !== undefined)
    {
      delete childProperty[uiPropertyKey];
      if (uiPropertyKey === "ui" && typeof propertyValue === "object" && propertyValue !== null)
      {
        ui = { ...((ui as object) || {}), ...(propertyValue as object) };
      }
      else
      {
        ui = { ...((ui as object) || {}), widget: propertyValue };
      }
    }
  }
  return ui;
}

function readSemanticRole(propertySchema: unknown): GenerationParameterRole | undefined
{
  if (isPlainObject(propertySchema) === false || isPlainObject(propertySchema.semantics) === false)
  {
    return undefined;
  }
  const role = propertySchema.semantics.role;
  return typeof role === "string" && GENERATION_PARAMETER_ROLES_SET.has(role) === true
    ? (role as GenerationParameterRole)
    : undefined;
}

function extractPropertySemanticsRole(childProperty: JsonType): GenerationParameterRole | undefined
{
  const role = readSemanticRole(childProperty);
  if ("semantics" in childProperty)
  {
    delete childProperty.semantics;
  }
  return role;
}

function inferWidgetFromRole(role: GenerationParameterRole, propertySchema: JsonType): string | undefined
{
  switch (role)
  {
    case GenerationParameterRole.AspectRatio:
      return "aspectRatio";
    case GenerationParameterRole.Prompt:
    case GenerationParameterRole.NegativePrompt:
      return "textarea";
    case GenerationParameterRole.GuidanceScale:
    case GenerationParameterRole.Strength:
    case GenerationParameterRole.InferenceSteps:
    case GenerationParameterRole.SafetyTolerance:
      return typeof propertySchema.minimum === "number" && typeof propertySchema.maximum === "number"
        ? "range"
        : undefined;
    default:
      return undefined;
  }
}

function isPlainObject(value: unknown): value is JsonType
{
  return value !== null && typeof value === "object" && Array.isArray(value) === false;
}

// Normalizes float and double schema types to standard JSON Schema number
function normalizeNumericSchemaType(schemaNode: JsonType): void
{
  if (schemaNode.type === "float" || schemaNode.type === "double")
  {
    if (schemaNode.format === undefined)
    {
      schemaNode.format = schemaNode.type;
    }
    schemaNode.type = "number";
  }
}

// Extracts UI options for either a single child schema or an array of schemas, preserving positional entries ("{}") so RJSF's MultiSchemaField and tuple items align by index
function extractChildUiSchema(schemaOrArray: JsonType): UiSchema | UiSchema[] | undefined
{
  if (Array.isArray(schemaOrArray) === true)
  {
    const extracted = schemaOrArray.map((entry: JsonType) => extractUiSchemaRecursive(entry, false));
    return extracted.some((entry: UiSchema | undefined) => entry !== undefined) === true
      ? extracted.map((entry: UiSchema | undefined) => entry ?? {})
      : undefined;
  }
  return extractUiSchemaRecursive(schemaOrArray, false);
}

// Recursively strips custom "ui" properties from a JSON Schema node, normalizes float/double types, and builds a matching nested RJSF uiSchema
function extractUiSchemaRecursive(schemaNode: JsonType, isRoot: boolean): UiSchema | undefined
{
  if (isPlainObject(schemaNode) === false)
  {
    return undefined;
  }

  normalizeNumericSchemaType(schemaNode);

  const nodeUiSchema: UiSchema = {};
  if (isRoot === false)
  {
    const semanticRole = extractPropertySemanticsRole(schemaNode);
    const ui: JsonType = extractPropertyUi(schemaNode);
    const explicitWidgetName = isPlainObject(ui) === true ? ui.widget : undefined;
    const isExplicitWidgetValid =
      typeof explicitWidgetName === "string"
      && explicitWidgetName.length > 0
      && isSupportedRjsfWidget(explicitWidgetName) === true;
    const inferredWidgetName =
      isExplicitWidgetValid === false && semanticRole !== undefined
        ? inferWidgetFromRole(semanticRole, schemaNode)
        : undefined;
    const effectiveWidgetName = isExplicitWidgetValid === true ? explicitWidgetName : inferredWidgetName;
    const sanitizedOptions: JsonType = isPlainObject(ui) === true ? { ...ui } : {};
    if (effectiveWidgetName !== undefined)
    {
      nodeUiSchema["ui:widget"] = effectiveWidgetName;
      if (Object.keys(sanitizedOptions).length > 0)
      {
        nodeUiSchema["ui:options"] = sanitizedOptions;
      }
    }
    else if (isPlainObject(ui) === true)
    {
      delete sanitizedOptions.widget;
      if (Object.keys(sanitizedOptions).length > 0)
      {
        nodeUiSchema["ui:options"] = sanitizedOptions;
      }
    }
  }

  if (isPlainObject(schemaNode.properties) === true)
  {
    for (const propertyName in schemaNode.properties)
    {
      const childUiSchema = extractUiSchemaRecursive(schemaNode.properties[propertyName], false);
      if (childUiSchema !== undefined)
      {
        nodeUiSchema[propertyName] = childUiSchema;
      }
    }
  }

  for (const nestedKey of [ "items", "oneOf", "anyOf" ] as const)
  {
    const nestedUiSchema = extractChildUiSchema(schemaNode[nestedKey]);
    if (nestedUiSchema !== undefined)
    {
      nodeUiSchema[nestedKey] = nestedUiSchema;
    }
  }

  return Object.keys(nodeUiSchema).length > 0 ? nodeUiSchema : undefined;
}

export function extractParameterRoles(rawSchema: JsonType | undefined): ReadonlyMap<string, GenerationParameterRole>
{
  const rolesByProperty = new Map<string, GenerationParameterRole>();
  if (isPlainObject(rawSchema) === false || isPlainObject(rawSchema.properties) === false)
  {
    return rolesByProperty;
  }

  for (const [ propertyName, propertySchema ] of Object.entries(rawSchema.properties))
  {
    const role = readSemanticRole(propertySchema);
    if (role !== undefined)
    {
      rolesByProperty.set(propertyName, role);
    }
  }
  return rolesByProperty;
}

// We recursively flatten "allOf" schemas by merging inner schema properties into the outer schema. The json-schema-merge-allof library used by RJSF drops "enum" when the outer schema lacks an "enum" property because it computes the intersection of enum values across all schemas. We perform a shallow merge so that "enum" (and other properties) are preserved, then recursively walk the schema tree (properties, items, oneOf, anyOf).
export function flattenAllofRecursive(schema: JsonType): JsonType
{
  if (typeof schema !== "object" || schema === null)
  {
    return schema;
  }

  // We flatten "allOf" by merging inner schemas into the outer one
  let node: Record<string, JsonType> = { ...schema };
  if (Array.isArray(node.allOf))
  {
    const allOf = node.allOf;
    delete node.allOf;
    for (const innerSchema of allOf)
    {
      if (typeof innerSchema === "object" && innerSchema !== null)
      {
        const flattenedInner = flattenAllofRecursive(innerSchema);
        const { $ref: _ref, allOf: _allOf, ...rest } = flattenedInner;
        // We merge inner properties, but let "enum" always overwrite
        node = { ...node, ...rest };
        if (Array.isArray(rest.enum))
        {
          node.enum = rest.enum;
        }
      }
    }
  }

  // We recursively walk child schemas
  if (typeof node.properties === "object" && node.properties !== null)
  {
    for (const propertyKey in node.properties)
    {
      node.properties[propertyKey] = flattenAllofRecursive(node.properties[propertyKey]);
    }
  }

  if (typeof node.items === "object" && node.items !== null)
  {
    node.items = flattenAllofRecursive(node.items);
  }

  for (const unionKey of [ "oneOf", "anyOf" ])
  {
    if (Array.isArray(node[unionKey]))
    {
      node[unionKey] = node[unionKey].map(flattenAllofRecursive);
    }
  }

  return node;
}

export function extractSchemaAndUiSchema(parameters: object): {
  schema: RJSFSchema,
  uiSchema: UiSchema
}
{
  const deepCopiedParameters: RJSFSchema = JSON.parse(JSON.stringify(parameters));
  const flattenedSchema = flattenAllofRecursive(deepCopiedParameters) as RJSFSchema;
  const uiSchema: UiSchema = extractUiSchemaRecursive(flattenedSchema, true) ?? {};
  return { schema: flattenedSchema, uiSchema };
}

function ErrorFallback({ error })
{
  return (
    <div role="alert">
      Internal error: <span style={{ color: "red" }}>{error.message}</span>
    </div>
  );
}

// We use the standard AJV8 validator without in-place mutation options (such as removeAdditional or useDefaults). Those mutative options delete and re-assign properties during schema branch evaluations, which corrupts compound schemas like oneOf and anyOf when users interact with the form.
const Form = withTheme(MantineTheme);

function sanitizeStoredDataAgainstSchema(
  candidateData: JsonType,
  schema: RJSFSchema
): JsonType
{
  if (candidateData === null || candidateData === undefined || typeof candidateData !== "object")
  {
    return candidateData;
  }
  const clonedData: JsonType = JSON.parse(JSON.stringify(candidateData));
  const validationResult = validator.rawValidation(schema, clonedData);
  if (validationResult.errors && validationResult.errors.length > 0)
  {
    for (const validationError of validationResult.errors)
    {
      if (validationError.keyword === "additionalProperties" && validationError.params?.additionalProperty)
      {
        delete clonedData[validationError.params.additionalProperty];
      }
      else if (validationError.instancePath && validationError.keyword !== "required")
      {
        const pathSegments = validationError.instancePath.split("/").filter(Boolean);
        if (pathSegments.length > 0)
        {
          const rootPropertyKey = pathSegments[0];
          delete clonedData[rootPropertyKey];
        }
      }
    }
  }
  return clonedData;
}

// Sanitizes the initial form data by populating missing defaults and pruning unattended properties. Stored form data (such as extension settings or command parameters) may contain obsolete keys from previous versions, invalid types from schema revisions, or miss new properties. We first sanitize candidate properties against schema constraints, populate defaults using RJSF's engine, retrieve the schema matching the active branch, and recursively filter out any keys not declared in the schema's path tree without resorting to destructive AJV in-place mutations.
function cleanFormDataWithSchema(
  formData: object | undefined,
  schema: RJSFSchema
): object | undefined
{
  if (formData === undefined)
  {
    return undefined;
  }
  const sanitizedFormData = sanitizeStoredDataAgainstSchema(formData as JsonType, schema);
  const schemaUtils = createSchemaUtils(validator, schema);
  const withDefaults = getDefaultFormState(validator, schema, sanitizedFormData, schema);
  if (withDefaults === undefined || typeof withDefaults !== "object")
  {
    return withDefaults;
  }
  // We resolve the schema for the active branch and build the corresponding path hierarchy
  const retrievedSchema = schemaUtils.retrieveSchema(schema, withDefaults);
  const pathSchema = schemaUtils.toPathSchema(retrievedSchema, "", withDefaults);

  // We recursively walk the path schema to keep only recognized properties
  function filterByPathSchema(currentData: JsonType, currentPathSchema: JsonType): JsonType
  {
    if (currentData === null || currentData === undefined || typeof currentData !== "object")
    {
      return currentData;
    }
    if (Array.isArray(currentData))
    {
      return currentData.map((item: JsonType, itemIndex: number) =>
      {
        const childPathSchema = currentPathSchema[itemIndex] ?? currentPathSchema[0];
        return childPathSchema ? filterByPathSchema(item, childPathSchema) : item;
      });
    }
    const result: Record<string, JsonType> = {};
    for (const propertyKey in currentData)
    {
      if (propertyKey in currentPathSchema && propertyKey !== "$name")
      {
        result[propertyKey] = filterByPathSchema(currentData[propertyKey], currentPathSchema[propertyKey]);
      }
    }
    return result;
  }

  return filterByPathSchema(withDefaults as JsonType, pathSchema as JsonType);
}

// Ensures boolean schema properties default to false when undefined and normalizes float and double types to number
function ensureSchemaBooleanDefaultValuesInPlace(schema: RJSFSchema): RJSFSchema
{
  if (schema.type === "object" && schema.properties)
  {
    for (const key in schema.properties)
    {
      const property: JsonType = schema.properties[key] as JsonType;
      if (property.type === "boolean" && property.default === undefined)
      {
        property.default = false;
      }
      normalizeNumericSchemaType(property);
      if (property.type === "object")
      {
        ensureSchemaBooleanDefaultValuesInPlace(property);
      }
    }
  }
  return schema;
}

function normalizeSchemaForForm(schema: RJSFSchema): RJSFSchema
{
  const clonedSchema = JSON.parse(JSON.stringify(schema)) as RJSFSchema;
  return ensureSchemaBooleanDefaultValuesInPlace(clonedSchema);
}

export function normalizeFormDataWithSchema(
  formData: object | undefined,
  schema: RJSFSchema
): object | undefined
{
  return cleanFormDataWithSchema(formData, normalizeSchemaForForm(schema));
}

export default function RjsfForm({
  initialFormData,
  schema,
  uiSchema,
  autoFocus = true,
  onChange,
  onValidationChange
}: RsfjFormType)
{
  const formRef = useRef(null);

  const withBooleanDefaultValueSchema = useMemo<RJSFSchema>(() =>
  {
    return normalizeSchemaForForm(schema);
  }, [ schema ]);

  // We sanitize the initial data once on mount so that stored settings pass validation immediately
  const cleanedInitialFormData = useMemo<object | undefined>(() =>
  {
    return cleanFormDataWithSchema(initialFormData, withBooleanDefaultValueSchema);
  }, [ initialFormData, withBooleanDefaultValueSchema ]);

  const [ formData, setFormData ] = useState(cleanedInitialFormData);

  useEffect(() =>
  {
    if (formData)
    {
      onChange(formData);
    }
    if (onValidationChange)
    {
      const validationResult = validator.rawValidation(withBooleanDefaultValueSchema, formData ?? {});
      onValidationChange(!validationResult.errors || validationResult.errors.length === 0);
    }
  }, [ formData ]);

  useEffect(() =>
  {
    if (autoFocus === false)
    {
      return;
    }
    const firstInput = formRef?.current?.formElement?.current?.querySelector(
      "input.mantine-TextInput-input, textarea"
    ) as HTMLElement | null;
    if (firstInput)
    {
      setTimeout(() =>
      {
        firstInput.focus();
      }, 100);
    }
  }, [ formRef, autoFocus ]);

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <Form
        ref={formRef}
        schema={withBooleanDefaultValueSchema}
        formData={formData}
        uiSchema={uiSchema}
        validator={validator}
        omitExtraData={true}
        liveOmit={true}
        onChange={(event) => setFormData(event.formData)}
        widgets={RJSF_WIDGETS}
      >
        {/* This prevents the default "Submit" button from being displayed */}
        <div></div>
      </Form>
    </ErrorBoundary>
  );
}
