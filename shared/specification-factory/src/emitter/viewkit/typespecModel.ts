import {
  getDiscriminator,
  getDoc,
  getSummary,
  Model,
  ModelProperty,
  Namespace,
  Program,
  Scalar,
  Type
} from "@typespec/compiler";
import {
  classifyScalarType,
  collectNamespaces,
  DocumentationType,
  EnumMemberSpec,
  extractDocumentation,
  extractEnumMembers,
  extractLiteralType,
  isArrayModelType,
  isRecordModelType,
  PICTEUS_NAMESPACE
} from "../common.js";

import {
  DslAliasName,
  getModelAliases,
  getUiDivider,
  getUiLayout,
  getUiMeterBound,
  getUiWidget,
  isCustomRenderer,
  isDslIgnored,
  isDslRoot,
  isSemanticRole,
  isUiLabel,
  isUiModifiers,
  isUiValue,
  UiDividerOptions,
  UiLayoutKind,
  UiMeterBoundKind,
  UiWidgetKind
} from "./decorators.js";


export type ViewKitEnumMember = EnumMemberSpec;

export interface ViewKitEnum extends DocumentationType
{

  readonly name: string;
  readonly members: ViewKitEnumMember[];

}

export type ViewKitTypeKind =
  | "string"
  | "number"
  | "boolean"
  | "enum"
  | "model"
  | "array"
  | "record"
  | "union"
  | "literal"
  | "unknown";

export interface ViewKitType
{

  readonly kind: ViewKitTypeKind;
  readonly name: string;
  readonly literalValue?: string | number | boolean;
  readonly elementType?: ViewKitType;
  readonly unionTypes?: ViewKitType[];

}

export interface ViewKitProperty extends DocumentationType
{

  readonly name: string;
  readonly optional: boolean;
  readonly type: ViewKitType;
  readonly defaultValue?: string | number | boolean;
  readonly isUiLabel?: boolean;
  readonly isUiValue?: boolean;
  readonly uiDivider?: UiDividerOptions;
  readonly uiMeterBound?: UiMeterBoundKind;
  readonly isUiModifiers?: boolean;
  readonly isSemanticRole?: boolean;

}

export interface ViewKitModel extends DocumentationType
{

  readonly name: string;
  readonly baseModelName?: string;
  readonly polymorphicRootName?: string;
  readonly isIntermediatePolymorphicBase: boolean;
  readonly isDiscriminated: boolean;
  readonly discriminatorValue?: string;
  readonly isDslRoot: boolean;
  readonly isDslIgnored: boolean;
  readonly aliases: DslAliasName[];
  readonly properties: ViewKitProperty[];
  readonly uiLayout?: UiLayoutKind;
  readonly uiWidget?: UiWidgetKind;
  readonly isCustomRenderer?: boolean;

}

export interface PolymorphicRoot extends DocumentationType
{

  readonly name: string;
  readonly discriminatorProperty: string;
  readonly derivedModels: ViewKitModel[];

}

export interface GrammarSpec
{

  readonly namespaceSummary?: string;
  readonly namespaceDoc?: string;
  readonly enums: ViewKitEnum[];
  readonly models: ViewKitModel[];
  readonly polymorphicRoots: PolymorphicRoot[];
  readonly uiElements: ViewKitModel[];
  readonly actionElements: ViewKitModel[];
  readonly rootModels: ViewKitModel[];

}

function resolveViewKitType(program: Program, type: Type): ViewKitType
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
      const scalar = type as Scalar;
      const scalarKind = classifyScalarType(scalar.name);
      if (scalarKind === "int")
      {
        return { kind: "number", name: "int" };
      }
      if (scalarKind === "float")
      {
        return { kind: "number", name: "float" };
      }
      if (scalarKind === "boolean")
      {
        return { kind: "boolean", name: "boolean" };
      }
      return { kind: "string", name: "string" };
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
          elementType: resolveViewKitType(program, type.indexer.value)
        };
      }
      if (isRecordModelType(type) === true)
      {
        return { kind: "record", name: "Record" };
      }
      return { kind: "model", name: type.name };
    }
    case "Union":
    {
      const unionTypes = Array.from(type.variants.values(), variant => resolveViewKitType(program, variant.type));
      return {
        kind: "union",
        name: unionTypes.map(unionType => unionType.name).join(" | "),
        unionTypes
      };
    }
    default:
      return { kind: "unknown", name: "unknown" };
  }
}

function getAllModelProperties(model: Model): Map<string, ModelProperty>
{
  const properties = new Map<string, ModelProperty>();
  for (const [ name, property ] of model.properties)
  {
    properties.set(name, property);
  }
  if (model.baseModel)
  {
    const baseProperties = getAllModelProperties(model.baseModel);
    for (const [ name, property ] of baseProperties)
    {
      if (!properties.has(name))
      {
        properties.set(name, property);
      }
    }
  }
  return properties;
}

function isBuiltinNamespace(namespace: Namespace): boolean
{
  let current: Namespace | undefined = namespace;
  while (current)
  {
    if (current.name === "TypeSpec")
    {
      return true;
    }
    current = current.namespace;
  }
  return false;
}

function findViewKitNamespaces(program: Program): Namespace[]
{
  const globalNamespace = program.getGlobalNamespaceType();
  const allNamespaces = collectNamespaces(globalNamespace);
  return allNamespaces.filter(
    (namespace) =>
    {
      return namespace.name === "ViewKit"
        && namespace.namespace?.name === PICTEUS_NAMESPACE
        && !isBuiltinNamespace(namespace)
        && (namespace.models.size > 0 || namespace.enums.size > 0);
    }
  );
}

export function extractTypeSpecViewKitModel(program: Program): GrammarSpec
{
  const viewKitNamespaces = findViewKitNamespaces(program);

  if (viewKitNamespaces.length === 0)
  {
    throw new Error("Could not locate any user ViewKit namespace with models or enums in TypeSpec program.");
  }

  const namespaceSummary = viewKitNamespaces.map((namespace) => getSummary(program, namespace)).find(Boolean);
  const namespaceDoc = viewKitNamespaces.map((namespace) => getDoc(program, namespace)).find(Boolean);
  const enums: ViewKitEnum[] = [];
  const models: ViewKitModel[] = [];

  for (const viewKitNamespace of viewKitNamespaces)
  {
    for (const [ enumName, enumType ] of viewKitNamespace.enums)
    {
      enums.push(
        {
          name: enumName,
          ...extractDocumentation(program, enumType),
          members: extractEnumMembers(program, enumType)
        }
      );
    }

    for (const [ modelName, modelType ] of viewKitNamespace.models)
    {
      if (modelName === "RecordUnknown" || modelName === "Array")
      {
        continue;
      }

      const properties: ViewKitProperty[] = [];
      let discriminatorValue: string | undefined = undefined;
      const allProperties = getAllModelProperties(modelType);

      for (const [ propertyName, property ] of allProperties)
      {
        const propertyType = resolveViewKitType(program, property.type);
        let defaultValue: string | number | boolean | undefined = undefined;

        if (property.defaultValue)
        {
          if (typeof property.defaultValue === "object" && property.defaultValue !== null)
          {
            if ("valueKind" in property.defaultValue && property.defaultValue.valueKind === "EnumValue")
            {
              const enumValue = property.defaultValue.value as { name?: string; value?: string };
              defaultValue = enumValue.name ?? enumValue.value;
            }
            else if ("value" in property.defaultValue)
            {
              if (typeof property.defaultValue.value === "object" && property.defaultValue.value !== null)
              {
                if ("name" in property.defaultValue.value)
                {
                  defaultValue = (property.defaultValue.value as { name: string }).name;
                }
                else if ("value" in property.defaultValue.value)
                {
                  defaultValue = (property.defaultValue.value as { value: string | number | boolean }).value;
                }
              }
              else
              {
                defaultValue = property.defaultValue.value as string | number | boolean;
              }
            }
            else if ("name" in property.defaultValue)
            {
              defaultValue = (property.defaultValue as { name: string }).name;
            }
          }
          else
          {
            defaultValue = property.defaultValue as string | number | boolean;
          }
        }

        if (propertyName === "type" && propertyType.kind === "literal")
        {
          discriminatorValue = String(propertyType.literalValue);
        }

        properties.push(
          {
            name: propertyName,
            ...extractDocumentation(program, property),
            optional: property.optional,
            type: propertyType,
            defaultValue,
            isUiLabel: isUiLabel(program, property),
            isUiValue: isUiValue(program, property),
            uiDivider: getUiDivider(program, property),
            uiMeterBound: getUiMeterBound(program, property),
            isUiModifiers: isUiModifiers(program, property),
            isSemanticRole: isSemanticRole(program, property)
          }
        );
      }

      const isDiscriminated = Boolean(getDiscriminator(program, modelType));
      const modelIsDslRoot = isDslRoot(program, modelType);
      const modelIsDslIgnored = isDslIgnored(program, modelType);
      const aliases = getModelAliases(program, modelType);

      let polymorphicRootName: string | undefined = undefined;
      let ancestorModel: Model | undefined = modelType.baseModel;
      while (ancestorModel !== undefined)
      {
        if (Boolean(getDiscriminator(program, ancestorModel)) === true && ancestorModel.baseModel === undefined)
        {
          polymorphicRootName = ancestorModel.name;
          break;
        }
        ancestorModel = ancestorModel.baseModel;
      }

      const isIntermediatePolymorphicBase = polymorphicRootName !== undefined && discriminatorValue === undefined;

      models.push(
        {
          name: modelName,
          ...extractDocumentation(program, modelType),
          baseModelName: modelType.baseModel?.name,
          polymorphicRootName,
          isIntermediatePolymorphicBase,
          isDiscriminated,
          discriminatorValue,
          isDslRoot: modelIsDslRoot,
          isDslIgnored: modelIsDslIgnored,
          aliases,
          properties,
          uiLayout: getUiLayout(program, modelType),
          uiWidget: getUiWidget(program, modelType),
          isCustomRenderer: isCustomRenderer(program, modelType)
        }
      );
    }
  }

  // We discover polymorphic roots dynamically via @discriminator
  const polymorphicRoots: PolymorphicRoot[] = [];
  for (const viewKitNamespace of viewKitNamespaces)
  {
    for (const [ modelName, modelType ] of viewKitNamespace.models)
    {
      const discriminator = getDiscriminator(program, modelType);
      if (discriminator && modelType.baseModel === undefined)
      {
        const derived = models.filter(
          model => model.polymorphicRootName === modelName && model.isIntermediatePolymorphicBase === false
        );
        polymorphicRoots.push(
          {
            name: modelName,
            ...extractDocumentation(program, modelType),
            discriminatorProperty: discriminator.propertyName,
            derivedModels: derived
          }
        );
      }
    }
  }

  const rootModels = models.filter((model) => model.isDslRoot);
  const uiElementRoot = polymorphicRoots.find((root) => root.name === "UiElement") ?? polymorphicRoots.find((root) => !root.name.toLowerCase().includes("action")) ?? polymorphicRoots[0];
  const actionElementRoot = polymorphicRoots.find((root) => root.name === "UiAction") ?? polymorphicRoots.find((root) => root.name.toLowerCase().includes("action")) ?? polymorphicRoots[1];

  const uiElements = uiElementRoot ? uiElementRoot.derivedModels : [];
  const actionElements = actionElementRoot ? actionElementRoot.derivedModels : [];

  return {
    namespaceSummary,
    namespaceDoc,
    enums,
    models,
    polymorphicRoots,
    uiElements,
    actionElements,
    rootModels
  };
}
