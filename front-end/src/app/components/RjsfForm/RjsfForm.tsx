import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { Checkbox, createTheme, MantineThemeProvider, Switch, Text, Textarea } from "@mantine/core";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { useTranslation } from "react-i18next";
import Form, { Widgets as MantineWidgets } from "@rjsf/mantine";
import validator from "@rjsf/validator-ajv8";
import {
  createSchemaUtils,
  type PartialTemplatesType,
  type RegistryWidgetsType,
  type RJSFSchema,
  type UiSchema
} from "@rjsf/utils";

import { GENERATION_PARAMETER_ROLES_SET, GenerationParameterRole } from "@picteus/shared-core";
import { JsonType } from "types";

import {
  CheckboxWidget,
  CollectionWidget,
  DirectoryPickerWidget,
  FilePickerWidget,
  ImagePickerWidget,
  PromptWidget,
  RadioWidget,
  RangeWidget,
  RepositoryWidget,
  SegmentedWidget,
  SwitchWidget,
  TagWidget
} from "./widgets";
import ObjectFieldTemplate from "./templates/ObjectFieldTemplate.tsx";

import "@mantine/dates/styles.css";


type RjsfFormPropsType = {
  readonly initialFormData?: object;
  readonly schema: RJSFSchema;
  readonly uiSchema?: UiSchema;
  readonly autoFocus?: boolean;
  readonly onChange: (formData: object) => void;
  readonly onValidationChange?: (isValid: boolean) => void;
};

const UI_PROPERTY_KEYS = [ "ui", "ui.widget", "ui:widget" ] as const;
const DEFAULT_TEXTAREA_ROWS = 5;
const MAXIMUM_CHIP_ENUM_OPTIONS = 4;
const AUTO_FOCUS_DELAY_MS = 100;
const AUTO_FOCUS_INPUT_SELECTOR = "input.mantine-TextInput-input, textarea";

const MEDIUM_LABEL_STYLES = {
  label: {
    fontWeight: 500
  }
} as const;

const RJSF_MANTINE_THEME = createTheme({
  components: {
    Checkbox: Checkbox.extend({
      styles: MEDIUM_LABEL_STYLES
    }),
    Switch: Switch.extend({
      styles: MEDIUM_LABEL_STYLES
    }),
    Textarea: Textarea.extend({
      defaultProps: {
        rows: DEFAULT_TEXTAREA_ROWS
      }
    })
  }
});

const RJSF_WIDGETS: RegistryWidgetsType =
  {
    repository: RepositoryWidget,
    collection: CollectionWidget,
    tag: TagWidget,
    image: ImagePickerWidget,
    file: FilePickerWidget,
    directory: DirectoryPickerWidget,
    prompt: PromptWidget,
    range: RangeWidget,
    segmented: SegmentedWidget,
    switch: SwitchWidget,
    CheckboxWidget,
    RadioWidget,
    aspectRatio: MantineWidgets.SelectWidget
  };

const RJSF_TEMPLATES: PartialTemplatesType =
  {
    ObjectFieldTemplate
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
  for (const uiPropertyKey of UI_PROPERTY_KEYS)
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

function isPromptParameterRole(role: GenerationParameterRole | undefined): boolean
{
  return role === GenerationParameterRole.Prompt || role === GenerationParameterRole.NegativePrompt;
}

function inferWidgetFromRole(role: GenerationParameterRole, propertySchema: JsonType): string | undefined
{
  if (isPromptParameterRole(role) === true)
  {
    return "prompt";
  }
  switch (role)
  {
    case GenerationParameterRole.AspectRatio:
      return "aspectRatio";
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

// Counts options for a scalar single-choice enum ("enum" or "oneOf" of "const" entries), returning undefined otherwise
function countSingleChoiceEnumOptions(schemaNode: JsonType): number | undefined
{
  if (schemaNode.type === "array")
  {
    return undefined;
  }
  if (Array.isArray(schemaNode.enum) === true)
  {
    return schemaNode.enum.length;
  }
  if (
    Array.isArray(schemaNode.oneOf) === true
    && schemaNode.oneOf.length > 0
    && schemaNode.oneOf.every((branch: unknown) => isPlainObject(branch) === true && "const" in branch) === true
  )
  {
    return schemaNode.oneOf.length;
  }
  return undefined;
}

// Infers a default widget when neither an explicit "ui.widget" nor a semantic role determines one
function inferDefaultWidget(schemaNode: JsonType): string | undefined
{
  const enumOptionCount = countSingleChoiceEnumOptions(schemaNode);
  if (enumOptionCount !== undefined && enumOptionCount >= 1 && enumOptionCount <= MAXIMUM_CHIP_ENUM_OPTIONS)
  {
    return "radio";
  }
  if (
    schemaNode.type === "boolean"
    && schemaNode.enum === undefined
    && schemaNode.oneOf === undefined
    && schemaNode.anyOf === undefined
  )
  {
    return "switch";
  }
  return undefined;
}

// Extracts UI options for an array of child schemas, preserving positional entries ("{}") so RJSF's MultiSchemaField and tuple items align by index
function extractUiSchemaArray(schemaArray: JsonType[]): UiSchema[] | undefined
{
  const extracted = schemaArray.map((entry: JsonType) => extractUiSchemaRecursive(entry, false));
  return extracted.some((entry: UiSchema | undefined) => entry !== undefined) === true
    ? extracted.map((entry: UiSchema | undefined) => entry ?? {})
    : undefined;
}

// Extracts UI options for either a single child schema or an array of schemas
function extractChildUiSchema(schemaOrArray: JsonType): UiSchema | UiSchema[] | undefined
{
  if (Array.isArray(schemaOrArray) === true)
  {
    return extractUiSchemaArray(schemaOrArray);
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
    const defaultWidgetName =
      isExplicitWidgetValid === false && inferredWidgetName === undefined
        ? inferDefaultWidget(schemaNode)
        : undefined;
    const resolvedWidgetName = isExplicitWidgetValid === true
      ? explicitWidgetName
      : (inferredWidgetName ?? defaultWidgetName);
    const effectiveWidgetName = resolvedWidgetName === "textarea" && isPromptParameterRole(semanticRole) === true
      ? "prompt"
      : resolvedWidgetName;
    const sanitizedOptions: JsonType = isPlainObject(ui) === true ? { ...ui } : {};
    if (effectiveWidgetName !== undefined)
    {
      nodeUiSchema["ui:widget"] = effectiveWidgetName;
      if ((effectiveWidgetName === "textarea" || effectiveWidgetName === "prompt") && typeof sanitizedOptions.rows !== "number")
      {
        sanitizedOptions.rows = DEFAULT_TEXTAREA_ROWS;
      }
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

  const itemsUiSchema = extractChildUiSchema(schemaNode.items);
  if (itemsUiSchema !== undefined)
  {
    nodeUiSchema.items = itemsUiSchema;
  }

  for (const unionKey of [ "oneOf", "anyOf" ] as const)
  {
    if (Array.isArray(schemaNode[unionKey]) === true)
    {
      const unionUiSchema = extractUiSchemaArray(schemaNode[unionKey]);
      if (unionUiSchema !== undefined)
      {
        nodeUiSchema[unionKey] = unionUiSchema;
      }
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

function ErrorFallback({ error }: FallbackProps): ReactElement
{
  const [ t ] = useTranslation();
  const errorMessage = error instanceof Error ? error.message : String(error);
  return (
    <Text role="alert" size="sm" c="red">
      {t("rjsfForm.internalError", { message: errorMessage })}
    </Text>
  );
}

// Sanitizes stored data against schema constraints without mutative AJV options (such as removeAdditional or useDefaults), which corrupt compound schemas like oneOf and anyOf during branch evaluations.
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

// Sanitizes the initial form data by populating missing defaults and pruning unrecognized properties. Stored form data (such as extension settings or command parameters) may contain obsolete keys from previous versions, invalid types from schema revisions, or miss new properties. We first sanitize candidate properties against schema constraints, populate defaults using RJSF's engine, and omit extra keys without resorting to destructive AJV in-place mutations.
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
  const schemaUtils = createSchemaUtils({ validator }, schema);
  const withDefaults = schemaUtils.getDefaultFormState(schema, sanitizedFormData);
  if (withDefaults === undefined || withDefaults === null || typeof withDefaults !== "object")
  {
    return withDefaults as object | undefined;
  }
  return schemaUtils.omitExtraData(schema, withDefaults) as object | undefined;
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
}: RjsfFormPropsType): ReactElement
{
  const containerRef = useRef<HTMLDivElement | null>(null);

  const withBooleanDefaultValueSchema = useMemo<RJSFSchema>(() =>
  {
    return normalizeSchemaForForm(schema);
  }, [ schema ]);

  // We sanitize the initial data once on mount so that stored settings pass validation immediately
  const cleanedInitialFormData = useMemo<object | undefined>(() =>
  {
    return cleanFormDataWithSchema(initialFormData, withBooleanDefaultValueSchema);
  }, [ initialFormData, withBooleanDefaultValueSchema ]);

  const [ formData, setFormData ] = useState<object | undefined>(cleanedInitialFormData);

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
    const firstInput = containerRef.current?.querySelector<HTMLElement>(AUTO_FOCUS_INPUT_SELECTOR);
    if (firstInput !== null && firstInput !== undefined)
    {
      const timeoutId = window.setTimeout(() =>
      {
        firstInput.focus();
      }, AUTO_FOCUS_DELAY_MS);
      return (): void =>
      {
        window.clearTimeout(timeoutId);
      };
    }
  }, [ autoFocus ]);

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <MantineThemeProvider inherit theme={RJSF_MANTINE_THEME}>
        <div ref={containerRef}>
          <Form
            schema={withBooleanDefaultValueSchema}
            initialFormData={cleanedInitialFormData}
            uiSchema={uiSchema}
            validator={validator}
            omitExtraData={true}
            liveOmit="onChange"
            onChange={event => setFormData(event.formData as object | undefined)}
            widgets={RJSF_WIDGETS}
            templates={RJSF_TEMPLATES}
          >
            {/* This prevents the default "Submit" button from being displayed */}
            <div></div>
          </Form>
        </div>
      </MantineThemeProvider>
    </ErrorBoundary>
  );
}
