// noinspection TypeScriptMissingConfigOption

import { CodeWriter } from "../codeWriter.js";
import { uncapitalizeText } from "./codegenModel.js";
import { GrammarSpec, ViewKitModel, ViewKitProperty } from "./typespecModel.js";
import { createGeneratedFileHeader } from "../common.js";


const PROPS_TYPE_SUFFIX = "PropsType";
const VIEW_SUFFIX = "View";
const COPYABLE_WRAPPER_NAME = "CopyableWrapper";
const UI_ELEMENT_ROOT_NAME = "UiElement";
const ACTION_ELEMENT_ROOT_NAME = "UiAction";
const UI_ELEMENT_VIEW_NAME = `${UI_ELEMENT_ROOT_NAME}${VIEW_SUFFIX}`;
const ACTION_ELEMENT_VIEW_NAME = `${ACTION_ELEMENT_ROOT_NAME}${VIEW_SUFFIX}`;
const SHARED_CORE_PACKAGE = "@picteus/shared-core";
const RENDERERS_PROP_NAME = "renderers";
const ON_ANCHOR_CLICK_PROP_NAME = "onAnchorClick";
const ON_IMAGE_CLICK_PROP_NAME = "onImageClick";
const TIMESTAMP_FORMATTER_PROP_NAME = "timestampFormatter";
const TEXT_SIZE_PROP_NAME = "size";
const TEXT_SIZE_TYPE_NAME = "UiElementViewTextSize";
const ON_ACTION_PROP_NAME = "onAction";
const UI_ELEMENT_VIEW_RENDERERS_TYPE_NAME = "UiElementViewRenderers";
const UI_ELEMENT_VIEW_CONTEXT_TYPE_NAME = "UiElementViewContextType";
const UI_ELEMENT_VIEW_CONTEXT_NAME = "UiElementViewContext";
const USE_UI_ELEMENT_VIEW_CONTEXT_NAME = "useUiElementViewContext";
const UI_ELEMENT_VIEW_PROVIDER_PROPS_TYPE_NAME = "UiElementViewProviderPropsType";
const UI_ELEMENT_VIEW_PROVIDER_NAME = "UiElementViewProvider";
const ELEMENT_RENDERER_CONTEXT_TYPE_NAME = "ElementRendererContext";

const MANTINE_IMPORTS: readonly string[] = [
  "Accordion",
  "ActionIcon",
  "Anchor",
  "Badge",
  "Box",
  "Button",
  "Card as MantineCard",
  "Code",
  "ColorSwatch",
  "CopyButton",
  "Divider",
  "Flex",
  "Image",
  "Loader",
  "Paper",
  "Progress",
  "Rating",
  "Stack",
  "Table",
  "Text",
  "Tooltip"
];

const TABLER_ICON_IMPORTS: readonly string[] = [
  "IconCheck",
  "IconCopy",
  "IconExternalLink"
];

function computeTypeScriptImports(spec: GrammarSpec): string[]
{
  const importNames = new Set<string>();

  // We include polymorphic base types (e.g., UiElement, ActionElement)
  for (const polymorphicRoot of spec.polymorphicRoots)
  {
    importNames.add(polymorphicRoot.name);
  }

  // We include root models (e.g., UiContainer, UiCard)
  for (const rootModel of spec.rootModels)
  {
    importNames.add(rootModel.name);
  }

  // We include all ViewKit enums (e.g., ButtonVariant, DividerStyle, Emphasis, etc.)
  for (const viewKitEnum of spec.enums)
  {
    importNames.add(viewKitEnum.name);
  }

  // We include all concrete UI element models
  for (const elementModel of spec.uiElements)
  {
    importNames.add(elementModel.name);
  }

  // We include all concrete Action element models
  for (const actionModel of spec.actionElements)
  {
    importNames.add(actionModel.name);
  }

  // We include all standalone models (excluding @dslIgnore mixins)
  for (const model of spec.models)
  {
    if (model.isDslIgnored !== true)
    {
      importNames.add(model.name);
    }
  }

  return Array.from(importNames);
}

function findModelProperty(
  model: ViewKitModel,
  predicate: (property: ViewKitProperty) => boolean,
  fallbackName: string
): ViewKitProperty | undefined
{
  return model.properties.find(predicate) ?? model.properties.find((property) => property.name === fallbackName);
}

function wrapWithCopyableModifier(nodeExpression: string, valueExpression: string = "element.value"): string
{
  return [
    `  const node = ${nodeExpression};`,
    ``,
    `  if (element.modifiers?.copyable)`,
    `  {`,
    `    return <${COPYABLE_WRAPPER_NAME} value={${valueExpression}}>{node}</${COPYABLE_WRAPPER_NAME}>;`,
    `  }`,
    `  return node;`
  ].join("\n");
}

function generateTypographyModifiers(): string
{
  return [
    `  const fontWeight = element.modifiers?.weight === TextWeight.heavy ? 700 : (element.modifiers?.weight === TextWeight.thin ? 300 : 400);`,
    `  const textColor = element.modifiers?.intensity === TextIntensity.low ? "dimmed" : (element.modifiers?.intensity === TextIntensity.high ? "bright" : undefined);`,
    `  const isMono = Boolean(element.modifiers?.monospace);`
  ].join("\n");
}

function generateBodyTextSize(): string
{
  return `  const { ${TEXT_SIZE_PROP_NAME}: textSize = "sm" } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`;
}

function generateComponentDefinition(
  componentName: string,
  propsTypeName: string,
  primaryPropName: string,
  primaryPropType: string,
  bodyContent: string
): string
{
  const propsTypeBlock = [
    `export type ${propsTypeName} =`,
    `{`,
    `  readonly ${primaryPropName}: ${primaryPropType};`,
    `  readonly onAction?: (action: ${ACTION_ELEMENT_ROOT_NAME}) => void;`,
    `  readonly className?: string;`,
    `  readonly style?: React.CSSProperties;`,
    `};`
  ].join("\n");

  const componentFunctionBlock = [
    `export function ${componentName}({ ${primaryPropName}, onAction, className, style }: ${propsTypeName}): ReactNode`,
    `{`,
    bodyContent,
    `}`
  ].join("\n");

  return `${propsTypeBlock}\n\n${componentFunctionBlock}`;
}

function generateStyleConstants(): string
{
  return [
    `const CONSTRAINED_STYLE: React.CSSProperties =`,
    `{`,
    `  minWidth: 0,`,
    `  maxWidth: "100%"`,
    `};`,
    ``,
    `const FULL_WIDTH_CONSTRAINED_STYLE: React.CSSProperties =`,
    `{`,
    `  width: "100%",`,
    `  minWidth: 0,`,
    `  maxWidth: "100%"`,
    `};`,
    ``,
    `const ACCORDION_CONTAINED_STYLE: React.CSSProperties =`,
    `{`,
    `  minWidth: 0,`,
    `  maxWidth: "100%",`,
    `  overflow: "hidden"`,
    `};`,
    ``,
    `const TEXT_WRAP_STYLE: React.CSSProperties =`,
    `{`,
    `  overflowWrap: "break-word"`,
    `};`,
    ``,
    `const BREAK_ALL_STYLE: React.CSSProperties =`,
    `{`,
    `  overflowWrap: "anywhere",`,
    `  wordBreak: "break-all"`,
    `};`,
    ``,
    `const MONO_TEXT_STYLE: React.CSSProperties =`,
    `{`,
    `  fontSize: "0.9em"`,
    `};`,
    ``,
    `const TABLE_HEADER_CELL_STYLE: React.CSSProperties =`,
    `{`,
    `  verticalAlign: "top",`,
    `  minWidth: 0,`,
    `  fontSize: "var(--mantine-font-size-xs)",`,
    `  fontWeight: 600,`,
    `  color: "var(--mantine-color-dimmed)",`,
    `  paddingTop: 4,`,
    `  paddingBottom: 4,`,
    `  ...TEXT_WRAP_STYLE`,
    `};`
  ].join("\n");
}

function generateTableCellAlignHelpers(): string
{
  return [
    `const TableCellAlignContext = React.createContext<TableColumnAlign | undefined>(undefined);`,
    ``,
    `function useTableCellFlexJustify(): "flex-end" | "center" | undefined`,
    `{`,
    `  const align = React.useContext(TableCellAlignContext);`,
    `  if (align === TableColumnAlign.right)`,
    `  {`,
    `    return "flex-end";`,
    `  }`,
    `  if (align === TableColumnAlign.center)`,
    `  {`,
    `    return "center";`,
    `  }`,
    `  return undefined;`,
    `}`
  ].join("\n");
}

function generateCopyableWrapper(): string
{
  const propsTypeName = `${COPYABLE_WRAPPER_NAME}${PROPS_TYPE_SUFFIX}`;

  return [
    `const SurfaceContext = React.createContext<boolean>(false);`,
    ``,
    `type ${propsTypeName} =`,
    `{`,
    `  readonly value: string;`,
    `  readonly children: ReactNode;`,
    `};`,
    ``,
    `function ${COPYABLE_WRAPPER_NAME}({ value, children }: ${propsTypeName}): ReactNode`,
    `{`,
    `  const isSubtleSurface = React.useContext(SurfaceContext);`,
    `  const [isActive, setIsActive] = React.useState<boolean>(false);`,
    `  const interactionHandlers = {`,
    `    onMouseEnter: () => setIsActive(true),`,
    `    onMouseLeave: () => setIsActive(false),`,
    `    onFocus: () => setIsActive(true),`,
    `    onBlur: () => setIsActive(false)`,
    `  };`,
    `  const copyButton = (`,
    `    <CopyButton value={value} timeout={1500}>`,
    `      {({ copied, copy }) => (`,
    `        <Tooltip label={copied ? "Copied" : "Copy"} withArrow position={isSubtleSurface ? "left" : "right"}>`,
    `          <ActionIcon`,
    `            color={copied ? "teal" : "gray"}`,
    `            variant="subtle"`,
    `            size="xs"`,
    `            style={{`,
    `              flexShrink: 0,`,
    `              opacity: (isActive || copied) ? 1 : 0,`,
    `              pointerEvents: (isActive || copied) ? "auto" : "none",`,
    `              transition: "opacity 120ms ease"`,
    `            }}`,
    `            onClick={(event) =>`,
    `            {`,
    `              event.stopPropagation();`,
    `              copy();`,
    `            }}`,
    `          >`,
    `            {copied ? <IconCheck size={12}/> : <IconCopy size={12}/>}`,
    `          </ActionIcon>`,
    `        </Tooltip>`,
    `      )}`,
    `    </CopyButton>`,
    `  );`,
    ``,
    `  if (isSubtleSurface)`,
    `  {`,
    `    return (`,
    `      <Flex align="center" justify="space-between" gap={6} wrap="nowrap" style={{ width: "100%", ...CONSTRAINED_STYLE }} {...interactionHandlers}>`,
    `        <Box style={{ ...CONSTRAINED_STYLE, ...TEXT_WRAP_STYLE, flex: 1, overflow: "hidden" }}>`,
    `          {children}`,
    `        </Box>`,
    `        {copyButton}`,
    `      </Flex>`,
    `    );`,
    `  }`,
    ``,
    `  return (`,
    `    <Flex align="center" gap={4} wrap="nowrap" component="span" style={{ display: "inline-flex", verticalAlign: "middle", ...CONSTRAINED_STYLE }} {...interactionHandlers}>`,
    `      <Box component="span" style={{ ...CONSTRAINED_STYLE, ...TEXT_WRAP_STYLE, flex: "0 1 auto", overflow: "hidden" }}>`,
    `        {children}`,
    `      </Box>`,
    `      {copyButton}`,
    `    </Flex>`,
    `  );`,
    `}`
  ].join("\n");
}

function generateCharacterTruncateHelper(): string
{
  return [
    `export function truncateCharacters(value: string, limit: number, position: TruncatePosition = TruncatePosition.end): string`,
    `{`,
    `  if (value.length <= limit || limit <= 0)`,
    `  {`,
    `    return value;`,
    `  }`,
    `  if (position === TruncatePosition.start)`,
    `  {`,
    `    return \`…\${value.slice(-limit)}\`;`,
    `  }`,
    `  if (position === TruncatePosition.middle)`,
    `  {`,
    `    const available = Math.max(2, limit - 1);`,
    `    const prefixLength = Math.ceil(available * 0.6);`,
    `    const suffixLength = available - prefixLength;`,
    `    return \`\${value.slice(0, prefixLength)}…\${value.slice(-suffixLength)}\`;`,
    `  }`,
    `  return \`\${value.slice(0, limit)}…\`;`,
    `}`
  ].join("\n");
}

function generateRatioFormatterHelper(): string
{
  return [
    `export function formatRatio(value: number, maxDenominator: number = 1000): string`,
    `{`,
    `  if (typeof value !== "number" || Number.isFinite(value) === false || value <= 0)`,
    `  {`,
    `    return String(value ?? "");`,
    `  }`,
    ``,
    `  const tolerance = 1e-5;`,
    `  let previousNumerator = 0;`,
    `  let previousDenominator = 1;`,
    `  let currentNumerator = 1;`,
    `  let currentDenominator = 0;`,
    `  let remainder = value;`,
    ``,
    `  while (true)`,
    `  {`,
    `    const integerPart = Math.floor(remainder);`,
    `    const nextNumerator = integerPart * currentNumerator + previousNumerator;`,
    `    const nextDenominator = integerPart * currentDenominator + previousDenominator;`,
    ``,
    `    if (nextDenominator > maxDenominator)`,
    `    {`,
    `      break;`,
    `    }`,
    ``,
    `    previousNumerator = currentNumerator;`,
    `    previousDenominator = currentDenominator;`,
    `    currentNumerator = nextNumerator;`,
    `    currentDenominator = nextDenominator;`,
    ``,
    `    const fractionalPart = remainder - integerPart;`,
    `    if (fractionalPart < tolerance || Math.abs(value - currentNumerator / currentDenominator) < tolerance)`,
    `    {`,
    `      break;`,
    `    }`,
    ``,
    `    remainder = 1 / fractionalPart;`,
    `  }`,
    ``,
    `  if (currentDenominator === 0)`,
    `  {`,
    `    return \`\${value}:1\`;`,
    `  }`,
    ``,
    `  return \`\${currentNumerator}:\${currentDenominator}\`;`,
    `}`
  ].join("\n");
}

function generateTimestampFormatterHelper(): string
{
  return [
    `export function formatTimestamp(value: number, format?: TimestampFormat): string`,
    `{`,
    `  const numericValue = typeof value === "number" ? value : Number(value);`,
    `  const timestampInMilliseconds = Number.isNaN(numericValue) === false ? numericValue : Date.parse(String(value));`,
    `  const date = new Date(timestampInMilliseconds);`,
    ``,
    `  if (Number.isNaN(date.getTime()) === true)`,
    `  {`,
    `    return String(value ?? "");`,
    `  }`,
    ``,
    `  const offsetTotalMinutes = -date.getTimezoneOffset();`,
    `  const sign = offsetTotalMinutes >= 0 ? "+" : "-";`,
    `  const absoluteMinutes = Math.abs(offsetTotalMinutes);`,
    `  const offsetHours = String(Math.floor(absoluteMinutes / 60)).padStart(2, "0");`,
    `  const offsetRemainingMinutes = String(absoluteMinutes % 60).padStart(2, "0");`,
    `  const offsetString = \`\${sign}\${offsetHours}:\${offsetRemainingMinutes}\`;`,
    ``,
    `  const year = date.getFullYear();`,
    `  const month = String(date.getMonth() + 1).padStart(2, "0");`,
    `  const day = String(date.getDate()).padStart(2, "0");`,
    `  const hours = String(date.getHours()).padStart(2, "0");`,
    `  const minutes = String(date.getMinutes()).padStart(2, "0");`,
    `  const seconds = String(date.getSeconds()).padStart(2, "0");`,
    ``,
    `  const datePart = \`\${year}-\${month}-\${day}\`;`,
    `  const timePart = \`\${hours}:\${minutes}:\${seconds}\`;`,
    ``,
    `  switch (format)`,
    `  {`,
    `    case TimestampFormat.date:`,
    `      return \`\${datePart}\`;`,
    `    case TimestampFormat.time:`,
    `      return \`\${timePart}\`;`,
    `    case TimestampFormat.relative:`,
    `    {`,
    `      const elapsedMilliseconds = Date.now() - date.getTime();`,
    `      const isFuture = elapsedMilliseconds < 0;`,
    `      const absoluteElapsedMilliseconds = Math.abs(elapsedMilliseconds);`,
    `      const elapsedSeconds = Math.floor(absoluteElapsedMilliseconds / 1000);`,
    `      const elapsedMinutes = Math.floor(elapsedSeconds / 60);`,
    `      const elapsedHours = Math.floor(elapsedMinutes / 60);`,
    `      const elapsedDays = Math.floor(elapsedHours / 24);`,
    ``,
    `      if (elapsedSeconds < 60)`,
    `      {`,
    `        return isFuture === true ? "in a few seconds" : "just now";`,
    `      }`,
    `      if (elapsedMinutes < 60)`,
    `      {`,
    `        return isFuture === true ? \`in \${elapsedMinutes}m\` : \`\${elapsedMinutes}m ago\`;`,
    `      }`,
    `      if (elapsedHours < 24)`,
    `      {`,
    `        return isFuture === true ? \`in \${elapsedHours}h\` : \`\${elapsedHours}h ago\`;`,
    `      }`,
    `      if (elapsedDays < 30)`,
    `      {`,
    `        return isFuture === true ? \`in \${elapsedDays}d\` : \`\${elapsedDays}d ago\`;`,
    `      }`,
    `      return \`\${datePart} \${timePart} \${offsetString}\`;`,
    `    }`,
    `    case TimestampFormat.datetime:`,
    `    default:`,
    `      return \`\${datePart} \${timePart}\`;`,
    `  }`,
    `}`
  ].join("\n");
}

function computeCustomRendererSlotName(model: ViewKitModel): string
{
  if (model.discriminatorValue)
  {
    return uncapitalizeText(model.discriminatorValue.replace(/-([a-z0-9])/g, (_matchedSubstring: string, letter: string) => letter.toUpperCase()));
  }

  let baseName = model.name;
  if (baseName.endsWith("Element"))
  {
    baseName = baseName.slice(0, -"Element".length);
  }
  return uncapitalizeText(baseName);
}

function generateElementRendererContext(): string
{
  return [
    `export type ${ELEMENT_RENDERER_CONTEXT_TYPE_NAME} =`,
    `{`,
    `  readonly ${ON_ACTION_PROP_NAME}?: (action: ${ACTION_ELEMENT_ROOT_NAME}) => void;`,
    `  readonly ${ON_ANCHOR_CLICK_PROP_NAME}?: (event: React.MouseEvent<HTMLAnchorElement>, url: string) => void;`,
    `  readonly className?: string;`,
    `  readonly style?: React.CSSProperties;`,
    `};`
  ].join("\n");
}

function generateUiElementViewRenderers(spec: GrammarSpec): string
{
  const customModels = spec.uiElements.filter((model) => model.isCustomRenderer);
  const rendererFields: string[] = [];

  for (const model of customModels)
  {
    const slotName = computeCustomRendererSlotName(model);
    rendererFields.push(`  readonly ${slotName}?: (element: ${model.name}, context: ${ELEMENT_RENDERER_CONTEXT_TYPE_NAME}) => ReactNode;`);
  }

  if (rendererFields.length === 0)
  {
    return [
      `export type ${UI_ELEMENT_VIEW_RENDERERS_TYPE_NAME} = Record<string, never>;`
    ].join("\n");
  }

  return [
    `export type ${UI_ELEMENT_VIEW_RENDERERS_TYPE_NAME} =`,
    `{`,
    rendererFields.join("\n"),
    `};`
  ].join("\n");
}

function generateUiElementViewContextAndProvider(): string
{
  return [
    `export type ${TEXT_SIZE_TYPE_NAME} = "xs" | "sm";`,
    ``,
    `export type ${UI_ELEMENT_VIEW_CONTEXT_TYPE_NAME} =`,
    `{`,
    `  readonly ${RENDERERS_PROP_NAME}?: ${UI_ELEMENT_VIEW_RENDERERS_TYPE_NAME};`,
    `  readonly ${ON_ANCHOR_CLICK_PROP_NAME}?: (event: React.MouseEvent<HTMLAnchorElement>, url: string) => void;`,
    `  readonly ${ON_IMAGE_CLICK_PROP_NAME}?: (event: React.MouseEvent<HTMLImageElement>, url: string) => void;`,
    `  readonly ${TIMESTAMP_FORMATTER_PROP_NAME}?: (timestampInMilliseconds: number, format?: TimestampFormat) => string;`,
    `  readonly ${TEXT_SIZE_PROP_NAME}?: ${TEXT_SIZE_TYPE_NAME};`,
    `};`,
    ``,
    `const ${UI_ELEMENT_VIEW_CONTEXT_NAME} = React.createContext<${UI_ELEMENT_VIEW_CONTEXT_TYPE_NAME}>(`,
    `  {`,
    `    ${RENDERERS_PROP_NAME}: undefined,`,
    `    ${ON_ANCHOR_CLICK_PROP_NAME}: undefined,`,
    `    ${ON_IMAGE_CLICK_PROP_NAME}: undefined,`,
    `    ${TIMESTAMP_FORMATTER_PROP_NAME}: undefined,`,
    `    ${TEXT_SIZE_PROP_NAME}: "sm"`,
    `  }`,
    `);`,
    ``,
    `export function ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}(): ${UI_ELEMENT_VIEW_CONTEXT_TYPE_NAME}`,
    `{`,
    `  return React.useContext(${UI_ELEMENT_VIEW_CONTEXT_NAME});`,
    `}`,
    ``,
    `export type ${UI_ELEMENT_VIEW_PROVIDER_PROPS_TYPE_NAME} = ${UI_ELEMENT_VIEW_CONTEXT_TYPE_NAME} &`,
    `{`,
    `  readonly children: ReactNode;`,
    `};`,
    ``,
    `export function ${UI_ELEMENT_VIEW_PROVIDER_NAME}({ ${RENDERERS_PROP_NAME}, ${ON_ANCHOR_CLICK_PROP_NAME}, ${ON_IMAGE_CLICK_PROP_NAME}, ${TIMESTAMP_FORMATTER_PROP_NAME}, ${TEXT_SIZE_PROP_NAME} = "sm", children }: ${UI_ELEMENT_VIEW_PROVIDER_PROPS_TYPE_NAME}): ReactNode`,
    `{`,
    `  return (`,
    `    <${UI_ELEMENT_VIEW_CONTEXT_NAME}.Provider value={{ ${RENDERERS_PROP_NAME}, ${ON_ANCHOR_CLICK_PROP_NAME}, ${ON_IMAGE_CLICK_PROP_NAME}, ${TIMESTAMP_FORMATTER_PROP_NAME}, ${TEXT_SIZE_PROP_NAME} }}>`,
    `      {children}`,
    `    </${UI_ELEMENT_VIEW_CONTEXT_NAME}.Provider>`,
    `  );`,
    `}`
  ].join("\n");
}

function generateUiElementComponent(model: ViewKitModel): string
{
  const componentName = `${model.name}${VIEW_SUFFIX}`;
  const propsTypeName = `${componentName}${PROPS_TYPE_SUFFIX}`;
  let renderBody = generateModelRenderBody(model);

  if (model.isCustomRenderer)
  {
    const slotName = computeCustomRendererSlotName(model);
    const delegationLines: string[] = [
      `  const { ${RENDERERS_PROP_NAME}, ${ON_ANCHOR_CLICK_PROP_NAME} } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
      ``,
      `  if (${RENDERERS_PROP_NAME}?.${slotName})`,
      `  {`,
      `    return ${RENDERERS_PROP_NAME}.${slotName}(element, { ${ON_ACTION_PROP_NAME}, ${ON_ANCHOR_CLICK_PROP_NAME}, className, style });`,
      `  }`
    ];

    renderBody = [
      ...delegationLines,
      ``,
      renderBody
    ].join("\n");
  }

  return generateComponentDefinition(
    componentName,
    propsTypeName,
    "element",
    model.name,
    renderBody
  );
}

function generateFreeFormElementComponent(): string
{
  const freeFormTypeAndHelper = [
    `export type FreeFormElement =`,
    `{`,
    `  readonly type: "free-form";`,
    `  readonly element: ReactNode;`,
    `  readonly className?: string;`,
    `  readonly style?: React.CSSProperties;`,
    `};`,
    ``,
    `export function freeForm(`,
    `  element: ReactNode,`,
    `  options?: { className?: string; style?: React.CSSProperties }`,
    `): FreeFormElement & UiElement`,
    `{`,
    `  return {`,
    `    type: "free-form",`,
    `    element,`,
    `    className: options?.className,`,
    `    style: options?.style`,
    `  } as unknown as FreeFormElement & UiElement;`,
    `}`
  ].join("\n");

  const componentDefinition = generateComponentDefinition(
    "FreeFormElementView",
    "FreeFormElementViewPropsType",
    "element",
    "ReactNode",
    [
      `  if (className || style)`,
      `  {`,
      `    return (`,
      `      <Box className={className} style={style}>`,
      `        {element}`,
      `      </Box>`,
      `    );`,
      `  }`,
      ``,
      `  return element;`
    ].join("\n")
  );

  return `${freeFormTypeAndHelper}\n\n${componentDefinition}`;
}

function generateActionElementComponent(model: ViewKitModel): string
{
  let body: string;
  if (model.discriminatorValue === "button")
  {
    body = [
      `  const variantMap =`,
      `    {`,
      `      [ButtonVariant.primary]: "filled",`,
      `      [ButtonVariant.secondary]: "light",`,
      `      [ButtonVariant.subtle]: "subtle",`,
      `      [ButtonVariant.danger]: "filled"`,
      `    } as const;`,
      ``,
      `  return (`,
      `    <Button`,
      `      size="xs"`,
      `      variant={variantMap[action.variant ?? ButtonVariant.secondary]}`,
      `      color={action.variant === ButtonVariant.danger ? "red" : undefined}`,
      `      disabled={action.disabled}`,
      `      onClick={() => ${ON_ACTION_PROP_NAME}?.(action)}`,
      `      className={className}`,
      `      style={style}`,
      `    >`,
      `      {action.label}`,
      `    </Button>`,
      `  );`
    ].join("\n");
  }
  else
  {
    body = [
      `  const { ${ON_ANCHOR_CLICK_PROP_NAME} } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
      ``,
      `  return (`,
      `    <Button`,
      `      component="a"`,
      `      href={action.url}`,
      `      target="_blank"`,
      `      rel="noopener noreferrer"`,
      `      size="xs"`,
      `      variant="subtle"`,
      `      rightSection={<IconExternalLink size={12}/>}`,
      `      onClick={(event: React.MouseEvent<HTMLAnchorElement>) =>`,
      `      {`,
      `        ${ON_ACTION_PROP_NAME}?.(action);`,
      `        ${ON_ANCHOR_CLICK_PROP_NAME}?.(event, action.url);`,
      `      }}`,
      `      className={className}`,
      `      style={style}`,
      `    >`,
      `      {action.label}`,
      `    </Button>`,
      `  );`
    ].join("\n");
  }

  const componentName = `${model.name}${VIEW_SUFFIX}`;
  const propsTypeName = `${componentName}${PROPS_TYPE_SUFFIX}`;

  return generateComponentDefinition(
    componentName,
    propsTypeName,
    "action",
    model.name,
    body
  );
}

function generateModelRenderBody(model: ViewKitModel): string
{
  // We inspect layout strategies
  if (model.uiLayout === "row")
  {
    return generateRowLayoutBody(model);
  }
  if (model.uiLayout === "row-slots")
  {
    return generateRowSlotsLayoutBody();
  }
  if (model.uiLayout === "flowing")
  {
    return generateFlowingLayoutBody();
  }
  if (model.uiLayout === "surface")
  {
    return generateSurfaceLayoutBody();
  }
  if (model.uiLayout === "table")
  {
    return generateTableLayoutBody();
  }
  if (model.uiLayout === "accordion")
  {
    return generateAccordionLayoutBody();
  }
  if (model.uiLayout === "repeating-group")
  {
    return generateRepeatingGroupLayoutBody();
  }

  // We inspect widget strategies
  switch (model.uiWidget)
  {
    case "meter":
      return generateMeterWidgetBody(model);
    case "number-stars":
      return generateStarsWidgetBody(model);
    case "string":
      return generateStringWidgetBody();
    case "strings":
      return generateStringsWidgetBody();
    case "code":
      return generateCodeWidgetBody();
    case "string-url":
      return generateStringUrlWidgetBody();
    case "ratio":
      return generateRatioWidgetBody();
    case "dimensions":
      return generateDimensionsWidgetBody();
    case "color":
      return generateColorWidgetBody();
    case "number-unbounded":
      return generateNumberUnboundedWidgetBody();
    case "boolean":
      return generateBooleanWidgetBody();
    case "timestamp":
      return generateTimestampWidgetBody();
    case "image-ref":
      return generateImageReferenceWidgetBody();
    case "divider":
      return generateDividerWidgetBody();
    case "markdown":
      return generateMarkdownWidgetBody();
    case "html":
      return generateHtmlWidgetBody();
    default:
      return generateFallbackWidgetBody(model);
  }
}

function generateRowLayoutBody(model: ViewKitModel): string
{
  const labelProperty = findModelProperty(model, (property) => property.isUiLabel === true, "label");
  const valueProperty = findModelProperty(model, (property) => property.isUiValue === true, "value");
  const dividerProperty = findModelProperty(model, (property) => property.uiDivider !== undefined, "withDivider");

  const labelExpression = labelProperty ? `element.${labelProperty.name}` : `""`;
  const valueExpression = valueProperty ? `element.${valueProperty.name}` : `null`;
  const withDividerCondition = dividerProperty ? `element.${dividerProperty.name}` : `false`;

  return [
    generateBodyTextSize(),
    `  return (`,
    `    <Box className={className} style={{ width: "100%", ...style }}>`,
    `      <Flex align="center" gap="xs" py={4}>`,
    `        <Text size={textSize} fw={500} c="dimmed" style={{ flexShrink: 0, userSelect: "none" }}>`,
    `          {${labelExpression}}`,
    `        </Text>`,
    `        <Divider orientation="vertical"/>`,
    `        <Box style={{ flex: 1, ...CONSTRAINED_STYLE }}>`,
    `          <UiElementView element={${valueExpression}} onAction={onAction}/>`,
    `        </Box>`,
    `      </Flex>`,
    `      {${withDividerCondition} && <Divider mt={4}/>}`,
    `    </Box>`,
    `  );`
  ].join("\n");
}

function generateRowSlotsLayoutBody(): string
{
  return [
    `  return (`,
    `    <Flex align="center" gap="xs" className={className} style={{ width: "100%", ...style }}>`,
    `      {element.slots.map((slot, slotIndex) => (`,
    `        <Box key={slotIndex} style={{ flex: slot.width !== undefined ? \`0 1 \${slot.width}%\` : 1, ...CONSTRAINED_STYLE }}>`,
    `          <UiElementView element={slot.content} onAction={onAction}/>`,
    `        </Box>`,
    `      ))}`,
    `    </Flex>`,
    `  );`
  ].join("\n");
}

function generateFlowingLayoutBody(): string
{
  return [
    generateBodyTextSize(),
    `  function renderSeparator(separator: Separator | undefined, index: number): ReactNode`,
    `  {`,
    `    switch (separator)`,
    `    {`,
    `      case Separator.bar:`,
    `        return <Divider key={\`sep-\${index}\`} orientation="vertical" h={12} style={{ alignSelf: "center" }}/>;`,
    `      case Separator.comma:`,
    `        return <Text key={\`sep-\${index}\`} size={textSize} c="dimmed" style={{ userSelect: "none", marginLeft: -4 }}>,</Text>;`,
    `      case Separator.dot:`,
    `        return <Text key={\`sep-\${index}\`} size="xs" c="dimmed" style={{ userSelect: "none" }}>•</Text>;`,
    `      case Separator.slash:`,
    `        return <Text key={\`sep-\${index}\`} size="xs" c="dimmed" style={{ userSelect: "none" }}>/</Text>;`,
    `      case Separator.dash:`,
    `        return <Text key={\`sep-\${index}\`} size="xs" c="dimmed" style={{ userSelect: "none" }}>–</Text>;`,
    `      case Separator.space:`,
    `        return <Box key={\`sep-\${index}\`} style={{ width: 4 }}/>;`,
    `      default:`,
    `        return null;`,
    `    }`,
    `  }`,
    ``,
    `  const flexJustify = useTableCellFlexJustify();`,
    ``,
    `  return (`,
    `    <Flex wrap="wrap" align="center" justify={flexJustify} gap="xs" className={className} style={{ width: "100%", ...style }}>`,
    `      {element.elements.map((childElement, childIndex) => (`,
    `        <React.Fragment key={childIndex}>`,
    `          {childIndex > 0 && renderSeparator(element.separator, childIndex)}`,
    `          <UiElementView element={childElement} onAction={onAction}/>`,
    `        </React.Fragment>`,
    `      ))}`,
    `    </Flex>`,
    `  );`
  ].join("\n");
}

function generateSurfaceLayoutBody(): string
{
  return [
    `  const effectiveVariant = element.variant ?? SurfaceVariant.subtle;`,
    `  const isPlain = effectiveVariant === SurfaceVariant.plain;`,
    `  const isSubtle = effectiveVariant === SurfaceVariant.subtle;`,
    `  const isOutlined = effectiveVariant === SurfaceVariant.outlined;`,
    ``,
    `  const childrenStack = (`,
    `    <Stack gap="xs" style={FULL_WIDTH_CONSTRAINED_STYLE}>`,
    `      {element.elements.map((childElement, childIndex) => (`,
    `        <${UI_ELEMENT_VIEW_NAME} key={childIndex} element={childElement} onAction={onAction}/>`,
    `      ))}`,
    `    </Stack>`,
    `  );`,
    ``,
    `  const body = isPlain ? childrenStack : (`,
    `    <Paper`,
    `      radius="sm"`,
    `      p="sm"`,
    `      withBorder={isOutlined}`,
    `      className={element.title ? undefined : className}`,
    `      style={{`,
    `        ...(isSubtle ? { backgroundColor: "light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))" } : {}),`,
    `        ...FULL_WIDTH_CONSTRAINED_STYLE,`,
    `        ...(element.title ? {} : style)`,
    `      }}`,
    `    >`,
    `      <SurfaceContext.Provider value={isSubtle}>`,
    `        {childrenStack}`,
    `      </SurfaceContext.Provider>`,
    `    </Paper>`,
    `  );`,
    ``,
    `  if (element.title)`,
    `  {`,
    `    return (`,
    `      <Stack gap={4} className={className} style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, ...style }}>`,
    `        <Text size="xs" fw={600} c="dimmed" tt="uppercase" lh={1.2}>`,
    `          {element.title}`,
    `        </Text>`,
    `        {body}`,
    `      </Stack>`,
    `    );`,
    `  }`,
    ``,
    `  return isPlain ? <Box className={className} style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, ...style }}>{body}</Box> : body;`
  ].join("\n");
}

function generateMeterWidgetBody(model: ViewKitModel): string
{
  const minimumProperty = findModelProperty(model, (property) => property.uiMeterBound === "minimum", "minimum");
  const maximumProperty = findModelProperty(model, (property) => property.uiMeterBound === "maximum", "maximum");
  const labelProperty = findModelProperty(model, (property) => property.uiMeterBound === "label", "label");
  const unitProperty = findModelProperty(model, (property) => property.uiMeterBound === "unit", "unit");

  const minimumExpression = minimumProperty ? `element.${minimumProperty.name} ?? 0` : `0`;
  const maximumExpression = maximumProperty ? `element.${maximumProperty.name} ?? 100` : `100`;
  const labelExpression = labelProperty ? `element.${labelProperty.name}` : `undefined`;
  const unitExpression = unitProperty ? `element.${unitProperty.name}` : `undefined`;

  return [
    `  const minimumValue = ${minimumExpression};`,
    `  const maximumValue = ${maximumExpression};`,
    `  const label = ${labelExpression};`,
    `  const unit = ${unitExpression};`,
    `  const percentage = Math.min(100, Math.max(0, ((element.value - minimumValue) / (maximumValue - minimumValue)) * 100));`,
    ``,
    `  return (`,
    `    <Flex align="center" gap="xs" className={className} style={{ width: "100%", ...style }}>`,
    `      <Progress value={percentage} size="sm" radius="xl" style={{ flex: 1 }}/>`,
    `      <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>`,
    `        {label ?? \`\${element.value}\${unit ? \` \${unit}\` : ""}\`}`,
    `      </Text>`,
    `    </Flex>`,
    `  );`
  ].join("\n");
}

function generateStarsWidgetBody(model: ViewKitModel): string
{
  const maximumProperty = findModelProperty(model, (property) => property.uiMeterBound === "maximum", "maximum");
  const maximumExpression = maximumProperty ? `element.${maximumProperty.name} ?? 5` : `5`;

  return [
    `  return (`,
    `    <Rating value={element.value} count={${maximumExpression}} fractions={2} readOnly size="sm" className={className} style={style}/>`,
    `  );`
  ].join("\n");
}

function generateShowMoreAnchor(indent: string, onClickLines: string[], styleExpression?: string): string[]
{
  return [
    `${indent}<Anchor`,
    `${indent}  component="button"`,
    `${indent}  type="button"`,
    `${indent}  size="xs"`,
    `${indent}  onClick={(event: React.MouseEvent<HTMLElement>) =>`,
    `${indent}  {`,
    `${indent}    event.stopPropagation();`,
    ...onClickLines.map(line => `${indent}    ${line}`),
    `${indent}  }}`,
    ...(styleExpression !== undefined ? [ `${indent}  style={${styleExpression}}` ] : []),
    `${indent}>`,
    `${indent}  {isExpanded ? "Show less" : "Show more"}`,
    `${indent}</Anchor>`
  ];
}

function generateStringWidgetBody(): string
{
  const typographyLines = generateTypographyModifiers();
  const lineModeToggleLines = [
    `if (isExpanded === false)`,
    `{`,
    `  const startHeight = textRef.current?.clientHeight ?? collapsedHeight;`,
    `  const endHeight = textRef.current?.scrollHeight ?? expandedHeight;`,
    `  if (startHeight !== undefined && endHeight !== undefined && startHeight > 0)`,
    `  {`,
    `    setCollapsedHeight(startHeight);`,
    `    setExpandedHeight(endHeight);`,
    `    setTargetHeight(startHeight);`,
    `    requestAnimationFrame(() => setTargetHeight(endHeight));`,
    `  }`,
    `  setIsClampedView(false);`,
    `  setIsExpanded(true);`,
    `}`,
    `else`,
    `{`,
    `  const startHeight = textRef.current?.scrollHeight ?? expandedHeight;`,
    `  const endHeight = collapsedHeight;`,
    `  if (startHeight !== undefined && endHeight !== undefined && endHeight > 0)`,
    `  {`,
    `    setExpandedHeight(startHeight);`,
    `    setTargetHeight(startHeight);`,
    `    requestAnimationFrame(() => setTargetHeight(endHeight));`,
    `  }`,
    `  else`,
    `  {`,
    `    setIsClampedView(true);`,
    `  }`,
    `  setIsExpanded(false);`,
    `}`
  ];
  const nodeExpression = [
    `(`,
    `    isLineMode ? (`,
    `      <Box className={className} style={{ ...CONSTRAINED_STYLE, ...style }}>`,
    `        <Box`,
    `          style={{`,
    `            overflow: "hidden",`,
    `            maxHeight: targetHeight,`,
    `            transition: targetHeight !== undefined ? "max-height 200ms ease" : undefined`,
    `          }}`,
    `          onTransitionEnd={() =>`,
    `          {`,
    `            setTargetHeight(undefined);`,
    `            if (isExpanded === false)`,
    `            {`,
    `              setIsClampedView(true);`,
    `            }`,
    `          }}`,
    `        >`,
    `          <Text`,
    `            ref={textRef}`,
    `            size={textSize}`,
    `            fw={fontWeight}`,
    `            c={textColor}`,
    `            ff={isMono ? "monospace" : undefined}`,
    `            lineClamp={isClampedView ? truncateLimit : undefined}`,
    `            style={{ ...(isMultiline ? { whiteSpace: "pre-wrap" } : {}), ...(isMono ? MONO_TEXT_STYLE : {}), ...TEXT_WRAP_STYLE }}`,
    `          >`,
    `            {element.value}`,
    `          </Text>`,
    `        </Box>`,
    `        {canShowMoreLines && (`,
    ...generateShowMoreAnchor("          ", lineModeToggleLines, `{ display: "inline-block", marginTop: 2 }`),
    `        )}`,
    `      </Box>`,
    `    ) : isBadge ? (`,
    `      canShowMoreCharacters ? (`,
    `        <Flex align="center" gap={4} component="span" style={{ display: "inline-flex", verticalAlign: "middle", ...CONSTRAINED_STYLE }}>`,
    `          <Badge size="sm" variant="light" className={className} style={style}>{displayedText}</Badge>`,
    ...generateShowMoreAnchor("          ", [ `setIsExpanded(!isExpanded);` ]),
    `        </Flex>`,
    `      ) : (`,
    `        <Badge size="sm" variant="light" className={className} style={style}>{displayedText}</Badge>`,
    `      )`,
    `    ) : isToken ? (`,
    `      <Code`,
    `        fw={fontWeight}`,
    `        c={textColor}`,
    `        ff={isMono ? "monospace" : undefined}`,
    `        className={className}`,
    `        style={{ ...CONSTRAINED_STYLE, ...BREAK_ALL_STYLE, ...style }}`,
    `      >`,
    `        {displayedText}`,
    `      </Code>`,
    `    ) : (`,
    `      <Text size={textSize} fw={fontWeight} c={textColor} ff={isMono ? "monospace" : undefined} style={{ ...(isMultiline ? { whiteSpace: "pre-wrap" } : {}), ...(isMono ? MONO_TEXT_STYLE : {}), ...TEXT_WRAP_STYLE, ...style }} className={className}>`,
    `        {displayedText}`,
    `        {canShowMoreCharacters && (`,
    ...generateShowMoreAnchor("          ", [ `setIsExpanded(!isExpanded);` ], `{ marginLeft: 4 }`),
    `        )}`,
    `      </Text>`,
    `    )`,
    `  )`
  ].join("\n");

  return [
    generateBodyTextSize(),
    `  const isBadge = element.representation === StringRepresentation.badge;`,
    `  const isToken = element.representation === StringRepresentation.token;`,
    `  const isMultiline = element.representation === StringRepresentation.multiline;`,
    `  const [isExpanded, setIsExpanded] = React.useState<boolean>(false);`,
    `  const [isClampedView, setIsClampedView] = React.useState<boolean>(true);`,
    `  const [targetHeight, setTargetHeight] = React.useState<number | undefined>(undefined);`,
    `  const [isClamped, setIsClamped] = React.useState<boolean>(false);`,
    `  const [collapsedHeight, setCollapsedHeight] = React.useState<number | undefined>(undefined);`,
    `  const [expandedHeight, setExpandedHeight] = React.useState<number | undefined>(undefined);`,
    `  const textRef = React.useRef<HTMLParagraphElement>(null);`,
    `  const truncate = element.modifiers?.truncate;`,
    `  const isDefaultMultiline = truncate === undefined && isMultiline;`,
    `  const truncateLimit = truncate?.limit ?? (isDefaultMultiline ? 5 : undefined);`,
    `  const truncateMode = truncate?.mode ?? (isDefaultMultiline ? TruncateMode.lines : TruncateMode.characters);`,
    `  const canShowMore = truncate?.showMore ?? true;`,
    `  const isLineMode = isBadge === false && isToken === false && truncateMode === TruncateMode.lines && typeof truncateLimit === "number" && truncateLimit > 0;`,
    `  const isCharacterMode = isLineMode === false && typeof truncateLimit === "number" && truncateLimit > 0;`,
    `  const shouldTruncateCharacters = isCharacterMode && typeof element.value === "string" && element.value.length > truncateLimit;`,
    `  const canShowMoreCharacters = shouldTruncateCharacters && canShowMore;`,
    `  const canShowMoreLines = isLineMode && canShowMore && (isClamped || isExpanded);`,
    `  const displayedText = (shouldTruncateCharacters && isExpanded === false) ? truncateCharacters(element.value, truncateLimit, truncate?.position) : element.value;`,
    ``,
    `  React.useEffect(() =>`,
    `  {`,
    `    if (isLineMode === false || isClampedView === false)`,
    `    {`,
    `      return;`,
    `    }`,
    ``,
    `    function checkClamp(): void`,
    `    {`,
    `      if (textRef.current)`,
    `      {`,
    `        const clientHeight = textRef.current.clientHeight;`,
    `        if (clientHeight === 0)`,
    `        {`,
    `          return;`,
    `        }`,
    `        const scrollHeight = textRef.current.scrollHeight;`,
    `        setIsClamped(scrollHeight > clientHeight);`,
    `        setCollapsedHeight(clientHeight);`,
    `        setExpandedHeight(scrollHeight);`,
    `      }`,
    `    }`,
    ``,
    `    checkClamp();`,
    `    const resizeObserver = typeof ResizeObserver !== "undefined" && textRef.current ? new ResizeObserver(checkClamp) : undefined;`,
    `    if (resizeObserver && textRef.current)`,
    `    {`,
    `      resizeObserver.observe(textRef.current);`,
    `    }`,
    `    if (typeof window !== "undefined")`,
    `    {`,
    `      window.addEventListener("resize", checkClamp);`,
    `      return () =>`,
    `      {`,
    `        resizeObserver?.disconnect();`,
    `        window.removeEventListener("resize", checkClamp);`,
    `      };`,
    `    }`,
    `    return () =>`,
    `    {`,
    `      resizeObserver?.disconnect();`,
    `    };`,
    `  }, [isLineMode, isClampedView, element.value, truncateLimit]);`,
    typographyLines,
    ``,
    wrapWithCopyableModifier(nodeExpression)
  ].join("\n");
}

function generateStringsWidgetBody(): string
{
  const typographyLines = generateTypographyModifiers();
  return [
    generateBodyTextSize(),
    `  const isBadge = element.representation === StringRepresentation.badge;`,
    `  const isToken = element.representation === StringRepresentation.token;`,
    `  const isMultiline = element.representation === StringRepresentation.multiline;`,
    typographyLines,
    ``,
    `  function getInlineSeparator(separator: Separator | undefined): string`,
    `  {`,
    `    switch (separator)`,
    `    {`,
    `      case Separator.bar:`,
    `        return " | ";`,
    `      case Separator.dot:`,
    `        return " • ";`,
    `      case Separator.slash:`,
    `        return " / ";`,
    `      case Separator.dash:`,
    `        return " – ";`,
    `      case Separator.space:`,
    `        return " ";`,
    `      case Separator.comma:`,
    `      default:`,
    `        return ", ";`,
    `    }`,
    `  }`,
    ``,
    `  const inlineSeparator = getInlineSeparator(element.separator);`,
    `  const joinedText = element.values.join(inlineSeparator);`,
    ``,
    `  const flexJustify = useTableCellFlexJustify();`,
    `  const node = isBadge ? (`,
    `    <Flex wrap="wrap" align="center" justify={flexJustify} gap="xs" className={className} style={{ ...CONSTRAINED_STYLE, ...style }}>`,
    `      {element.values.map((itemValue, itemIndex) => (`,
    `        <Badge key={itemIndex} size="sm" variant="light">{itemValue}</Badge>`,
    `      ))}`,
    `    </Flex>`,
    `  ) : isToken ? (`,
    `    <Flex wrap="wrap" align="center" justify={flexJustify} gap="xs" className={className} style={{ ...CONSTRAINED_STYLE, ...style }}>`,
    `      {element.values.map((itemValue, itemIndex) => (`,
    `        <Code key={itemIndex} ff={isMono ? "monospace" : undefined}>{itemValue}</Code>`,
    `      ))}`,
    `    </Flex>`,
    `  ) : (`,
    `    <Text`,
    `      size={textSize}`,
    `      fw={fontWeight}`,
    `      c={textColor}`,
    `      ff={isMono ? "monospace" : undefined}`,
    `      className={className}`,
    `      style={{ ...(isMultiline ? { whiteSpace: "pre-wrap" } : {}), ...(isMono ? MONO_TEXT_STYLE : {}), ...TEXT_WRAP_STYLE, ...style }}`,
    `    >`,
    `      {element.values.map((itemValue, itemIndex) => (`,
    `        <React.Fragment key={itemIndex}>`,
    `          {itemIndex > 0 && (`,
    `            <span style={{ color: "var(--mantine-color-dimmed)", userSelect: "none" }}>`,
    `              {inlineSeparator}`,
    `            </span>`,
    `          )}`,
    `          <span>{itemValue}</span>`,
    `        </React.Fragment>`,
    `      ))}`,
    `    </Text>`,
    `  );`,
    ``,
    `  if (element.modifiers?.copyable)`,
    `  {`,
    `    return <CopyableWrapper value={joinedText}>{node}</CopyableWrapper>;`,
    `  }`,
    `  return node;`
  ].join("\n");
}

function generateCodeWidgetBody(): string
{
  const nodeExpression = [
    `(`,
    `    <Code block className={className} style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, whiteSpace: "pre-wrap", ...BREAK_ALL_STYLE, ...style }}>`,
    `      {element.value}`,
    `    </Code>`,
    `  )`
  ].join("\n");

  return wrapWithCopyableModifier(nodeExpression);
}

function generateStringUrlWidgetBody(): string
{
  return [
    `  const { ${ON_ANCHOR_CLICK_PROP_NAME}, ${TEXT_SIZE_PROP_NAME}: textSize = "sm" } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
    `  const isSubtleSurface = React.useContext(SurfaceContext);`,
    `  const label = element.label ?? element.value;`,
    `  const isSingleLineTruncate = element.modifiers?.truncate?.mode === TruncateMode.lines && element.modifiers?.truncate?.limit === 1 && element.modifiers?.truncate?.showMore === false;`,
    `  const handleLinkClick = ${ON_ANCHOR_CLICK_PROP_NAME} ? (event: React.MouseEvent<HTMLAnchorElement>) => ${ON_ANCHOR_CLICK_PROP_NAME}(event, element.value) : undefined;`,
    ``,
    `  const node = (`,
    `    <Anchor`,
    `      href={element.value}`,
    `      target="_blank"`,
    `      rel="noopener noreferrer"`,
    `      size={textSize}`,
    `      className={className}`,
    `      style={{`,
    `        ...CONSTRAINED_STYLE,`,
    `        ...(isSingleLineTruncate`,
    `          ? { display: isSubtleSurface ? "block" : "inline-block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }`,
    `          : BREAK_ALL_STYLE),`,
    `        ...style`,
    `      }}`,
    `      onClick={handleLinkClick}`,
    `    >`,
    `      {label}`,
    `    </Anchor>`,
    `  );`,
    ``,
    `  if (element.modifiers?.copyable)`,
    `  {`,
    `    return <${COPYABLE_WRAPPER_NAME} value={element.value}>{node}</${COPYABLE_WRAPPER_NAME}>;`,
    `  }`,
    `  return node;`
  ].join("\n");
}

function generateRepresentableScalarBody(
  valueVariableName: string,
  valueSetupLine: string,
  withTypography: boolean
): string
{
  const textNode = withTypography === true
    ? `      <Text size={textSize} fw={fontWeight} c={textColor} ff={isMono ? "monospace" : undefined} className={className} style={{ ...(isMono ? MONO_TEXT_STYLE : {}), ...TEXT_WRAP_STYLE, ...style }}>\n        {${valueVariableName}}\n      </Text>`
    : `      <Text size={textSize} className={className} style={{ ...TEXT_WRAP_STYLE, ...style }}>\n        {${valueVariableName}}\n      </Text>`;

  const nodeExpression = [
    `(`,
    `    isBadge ? (`,
    `      <Badge variant="outline" size="sm" className={className} style={style}>{${valueVariableName}}</Badge>`,
    `    ) : (`,
    textNode,
    `    )`,
    `  )`
  ].join("\n");

  return [
    generateBodyTextSize(),
    `  const isBadge = element.representation === Representation.badge;`,
    valueSetupLine,
    ...(withTypography === true ? [ generateTypographyModifiers(), `` ] : []),
    wrapWithCopyableModifier(nodeExpression, valueVariableName)
  ].join("\n");
}

function generateRatioWidgetBody(): string
{
  return generateRepresentableScalarBody("formattedRatio", `  const formattedRatio = formatRatio(element.value);`, true);
}

function generateDimensionsWidgetBody(): string
{
  return generateRepresentableScalarBody(
    "formattedDimensions",
    `  const formattedDimensions = \`\${element.width.toLocaleString()} x \${element.height.toLocaleString()}\`;`,
    false
  );
}

function generateColorWidgetBody(): string
{
  const nodeExpression = [
    `showText ? (`,
    `      <Flex align="center" gap="xs" className={className} style={style}>`,
    `        {swatchNode}`,
    `        <Text size={textSize} ff="monospace" style={MONO_TEXT_STYLE}>{textContent}</Text>`,
    `      </Flex>`,
    `    ) : (`,
    `      <Box className={className} style={{ display: "inline-flex", ...style }}>`,
    `        {swatchNode}`,
    `      </Box>`,
    `    )`
  ].join("\n");

  return [
    generateBodyTextSize(),
    `  const swatchSize =`,
    `    {`,
    `      [Size.small]: 16,`,
    `      [Size.medium]: 22,`,
    `      [Size.large]: 32`,
    `    }[element.size ?? Size.medium];`,
    `  const swatchRadius = element.shape === Shape.square ? "xs" : "xl";`,
    `  const textContent = element.label ?? element.value;`,
    `  const showText = element.showText ?? true;`,
    `  const swatchNode = <ColorSwatch color={element.value} size={swatchSize} radius={swatchRadius}/>;`,
    ``,
    wrapWithCopyableModifier(nodeExpression)
  ].join("\n");
}

function generateNumberUnboundedWidgetBody(): string
{
  return generateRepresentableScalarBody("text", `  const text = \`\${element.value}\${element.unit ? \` \${element.unit}\` : ""}\`;`, true);
}

function generateBooleanWidgetBody(): string
{
  const typographyLines = generateTypographyModifiers();
  const label = "element.value ? (element.trueLabel ?? \"true\") : (element.falseLabel ?? \"false\")";
  const nodeExpression = [
    `(`,
    `    isBadge ? (`,
    `      <Badge color={toneColor} size="sm" variant="light" className={className} style={style}>{label}</Badge>`,
    `    ) : (`,
    `      <Text size={textSize} fw={fontWeight} c={textColor} ff={isMono ? "monospace" : undefined} className={className} style={{ ...(isMono ? MONO_TEXT_STYLE : {}), ...TEXT_WRAP_STYLE, ...style }}>`,
    `        {label}`,
    `      </Text>`,
    `    )`,
    `  )`
  ].join("\n");

  return [
    generateBodyTextSize(),
    `  const isBadge = element.representation === Representation.badge;`,
    `  const label = ${label};`,
    `  const toneColor =`,
    `    {`,
    `      [Tone.neutral]: "gray",`,
    `      [Tone.success]: "teal",`,
    `      [Tone.warning]: "yellow",`,
    `      [Tone.danger]: "red"`,
    `    }[element.tone ?? Tone.neutral];`,
    typographyLines,
    ``,
    wrapWithCopyableModifier(nodeExpression, "label")
  ].join("\n");
}

function generateTimestampWidgetBody(): string
{
  const nodeExpression = `<Text size={textSize} className={className} style={style}>{formattedTimestamp}</Text>`;
  return [
    `  const { ${TIMESTAMP_FORMATTER_PROP_NAME}, ${TEXT_SIZE_PROP_NAME}: textSize = "sm" } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
    `  const formattedTimestamp = ${TIMESTAMP_FORMATTER_PROP_NAME}?.(element.value, element.format) ?? formatTimestamp(element.value, element.format);`,
    wrapWithCopyableModifier(nodeExpression, "formattedTimestamp")
  ].join("\n");
}

function generateImageReferenceWidgetBody(): string
{
  return [
    `  const { ${ON_IMAGE_CLICK_PROP_NAME} } = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
    `  const [loadedSrc, setLoadedSrc] = React.useState<string | undefined>(undefined);`,
    `  const isLoading = loadedSrc !== element.src;`,
    ``,
    `  return (`,
    `    <Box`,
    `      className={className}`,
    `      style={{ position: "relative", display: "inline-block", width: element.width, height: element.height, maxWidth: "100%", borderRadius: element.radius, overflow: "hidden", ...style }}`,
    `    >`,
    `      <Image`,
    `        key={element.src}`,
    `        src={element.src}`,
    `        fit={element.fit ?? ImageFit.cover}`,
    `        radius={element.radius}`,
    `        onLoad={() => setLoadedSrc(element.src)}`,
    `        onError={() => setLoadedSrc(element.src)}`,
    `        onClick={element.openable ? (event) => ${ON_IMAGE_CLICK_PROP_NAME}?.(event, element.src) : undefined}`,
    `        style={{ width: "100%", height: "100%", cursor: element.openable ? "pointer" : undefined }}`,
    `      />`,
    `      {isLoading && (`,
    `        <Box`,
    `          style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}`,
    `        >`,
    `          <Loader size="sm"/>`,
    `        </Box>`,
    `      )}`,
    `      {element.modifiers?.copyable && (`,
    `        <Box style={{ position: "absolute", top: 4, right: 4 }}>`,
    `          <CopyButton value={element.src} timeout={1500}>`,
    `            {({ copied, copy }) => (`,
    `              <Tooltip label={copied ? "Copied" : "Copy image URL"} withArrow>`,
    `                <ActionIcon`,
    `                  color={copied ? "teal" : "gray"}`,
    `                  variant="light"`,
    `                  size="sm"`,
    `                  onClick={(event) =>`,
    `                  {`,
    `                    event.stopPropagation();`,
    `                    copy();`,
    `                  }}`,
    `                >`,
    `                  {copied ? <IconCheck size={14}/> : <IconCopy size={14}/>}`,
    `                </ActionIcon>`,
    `              </Tooltip>`,
    `            )}`,
    `          </CopyButton>`,
    `        </Box>`,
    `      )}`,
    `    </Box>`,
    `  );`
  ].join("\n");
}

function generateTableLayoutBody(): string
{
  return [
    `  const isSubtleSurface = React.useContext(SurfaceContext);`,
    `  const columnCount = element.columns?.length ?? element.rows?.[0]?.cells?.length ?? 0;`,
    `  const columnsList = element.columns ?? Array.from({ length: columnCount }, () => ({ width: undefined, widthMode: undefined, align: undefined, header: undefined }));`,
    `  const hasExplicitColumnWidths = columnsList.some(column => column.width !== undefined);`,
    ``,
    `  function computeColumnWidth(column: TableColumn | undefined, fillWhenFlexible: boolean = false): string | undefined`,
    `  {`,
    `    if (column?.width !== undefined)`,
    `    {`,
    `      return column.widthMode === TableColumnWidthMode.maximum ? "1%" : \`\${column.width}%\`;`,
    `    }`,
    `    return fillWhenFlexible && hasExplicitColumnWidths ? "100%" : undefined;`,
    `  }`,
    ``,
    `  function renderCellContent(column: TableColumn | undefined, contentNode: ReactNode): ReactNode`,
    `  {`,
    `    const isMax = column?.width !== undefined && column.widthMode === TableColumnWidthMode.maximum;`,
    `    if (isMax)`,
    `    {`,
    `      return (`,
    `        <Box style={{ width: "max-content", maxWidth: \`\${column.width}cqw\`, display: "inline-block", minWidth: 0, ...TEXT_WRAP_STYLE }}>`,
    `          {contentNode}`,
    `        </Box>`,
    `      );`,
    `    }`,
    `    return contentNode;`,
    `  }`,
    ``,
    `  return (`,
    `    <Box className={className} style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, containerType: "inline-size", ...style }}>`,
    `      <Table`,
    `        striped={element.isStriped}`,
    `        highlightOnHover={isSubtleSurface === false}`,
    `        withColumnBorders={element.withColumnSeparators}`,
    `        withRowBorders={element.withRowSeparators}`,
    `        style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, ...(isSubtleSurface ? { tableLayout: "fixed" } : {}) }}`,
    `      >`,
    `        <colgroup>`,
    `          {columnsList.map((column, columnIndex) => (`,
    `            <col key={columnIndex} style={{ width: computeColumnWidth(column) }}/>`,
    `          ))}`,
    `        </colgroup>`,
    `        {element.columns?.some((column) => Boolean(column.header)) && (`,
    `          <Table.Thead>`,
    `            <Table.Tr>`,
    `              {element.columns.map((column, columnIndex) => (`,
    `                <Table.Th`,
    `                  key={columnIndex}`,
    `                  style={{`,
    `                    textAlign: column.align ?? "left",`,
    `                    width: computeColumnWidth(column),`,
    `                    ...TABLE_HEADER_CELL_STYLE`,
    `                  }}`,
    `                >`,
    `                  {renderCellContent(column, column.header ?? "")}`,
    `                </Table.Th>`,
    `              ))}`,
    `            </Table.Tr>`,
    `          </Table.Thead>`,
    `        )}`,
    `        <Table.Tbody>`,
    `          {element.rows.map((row, rowIndex) => (`,
    `            <Table.Tr key={rowIndex}>`,
    `              {row.cells.map((cell, cellIndex) => (`,
    `                <Table.Td`,
    `                  key={cellIndex}`,
    `                  style={{`,
    `                    textAlign: columnsList[cellIndex]?.align ?? "left",`,
    `                    width: computeColumnWidth(columnsList[cellIndex], true),`,
    `                    ...(hasExplicitColumnWidths && columnsList[cellIndex]?.width === undefined ? { maxWidth: 0 } : {}),`,
    `                    minWidth: 0,`,
    `                    ...TEXT_WRAP_STYLE,`,
    `                    ...(isSubtleSurface ? { paddingTop: rowIndex === 0 ? 0 : 5, paddingBottom: rowIndex === element.rows.length - 1 ? 0 : 5, paddingLeft: 0, paddingRight: cellIndex < row.cells.length - 1 ? 8 : 0, border: "none", verticalAlign: "middle" } : {})`,
    `                  }}`,
    `                >`,
    `                  <TableCellAlignContext.Provider value={columnsList[cellIndex]?.align}>`,
    `                    {renderCellContent(columnsList[cellIndex], <${UI_ELEMENT_VIEW_NAME} element={cell} onAction={onAction}/>)}`,
    `                  </TableCellAlignContext.Provider>`,
    `                </Table.Td>`,
    `              ))}`,
    `            </Table.Tr>`,
    `          ))}`,
    `        </Table.Tbody>`,
    `      </Table>`,
    `    </Box>`,
    `  );`
  ].join("\n");
}

function generateRepeatingGroupLayoutBody(): string
{
  return [
    generateBodyTextSize(),
    `  return (`,
    `    <Box className={className} style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, ...style }}>`,
    `      {element.title && <Text fw={600} size={textSize} mb="xs">{element.title}</Text>}`,
    `      <Flex direction="column" gap="xs" style={FULL_WIDTH_CONSTRAINED_STYLE}>`,
    `        {element.entries.map((entry, entryIndex) => (`,
    `          <Box key={entryIndex} p="xs" style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: "var(--mantine-radius-sm)", ...CONSTRAINED_STYLE, ...TEXT_WRAP_STYLE }}>`,
    `            <Text fw={500} size={textSize} c="dimmed">{entry.label}</Text>`,
    `            {entry.value && <${UI_ELEMENT_VIEW_NAME} element={entry.value} onAction={onAction}/>}`,
    `            {entry.elements && entry.elements.map((childElement, childIndex) => (`,
    `              <${UI_ELEMENT_VIEW_NAME} key={childIndex} element={childElement} onAction={onAction}/>`,
    `            ))}`,
    `          </Box>`,
    `        ))}`,
    `      </Flex>`,
    `    </Box>`,
    `  );`
  ].join("\n");
}

function generateAccordionLayoutBody(): string
{
  return [
    generateBodyTextSize(),
    `  return (`,
    `    <Accordion`,
    `      defaultValue={element.defaultExpanded ? "group" : undefined}`,
    `      variant="separated"`,
    `      className={className}`,
    `      style={{ ...FULL_WIDTH_CONSTRAINED_STYLE, ...style }}`,
    `      styles={{`,
    `        item: ACCORDION_CONTAINED_STYLE,`,
    `        content: ACCORDION_CONTAINED_STYLE,`,
    `        panel: ACCORDION_CONTAINED_STYLE`,
    `      }}`,
    `    >`,
    `      <Accordion.Item value="group">`,
    `        <Accordion.Control>`,
    `          <Flex align="center" justify="space-between" pr="sm" style={{ width: "100%", minWidth: 0 }}>`,
    `            <Text size={textSize} fw={500}>{element.title}</Text>`,
    `            {element.summary && <Badge size="xs" variant="light" color="gray" style={{ flexShrink: 0 }}>{element.summary}</Badge>}`,
    `          </Flex>`,
    `        </Accordion.Control>`,
    `        <Accordion.Panel>`,
    `          <Flex direction="column" gap="xs" style={FULL_WIDTH_CONSTRAINED_STYLE}>`,
    `            {element.elements.map((childElement, childIndex) => (`,
    `              <${UI_ELEMENT_VIEW_NAME} key={childIndex} element={childElement} onAction={onAction}/>`,
    `            ))}`,
    `          </Flex>`,
    `        </Accordion.Panel>`,
    `      </Accordion.Item>`,
    `    </Accordion>`,
    `  );`
  ].join("\n");
}

function generateDividerWidgetBody(): string
{
  return [
    `  const isDashed = element.style === DividerStyle.dashed;`,
    `  return <Divider variant={isDashed ? "dashed" : "solid"} className={className} style={style}/>;`
  ].join("\n");
}

function generateMarkdownWidgetBody(): string
{
  return [
    generateBodyTextSize(),
    wrapWithCopyableModifier(
      `<Text size={textSize} style={{ whiteSpace: "pre-wrap", ...style }} className={className}>{element.value}</Text>`,
      "element.value"
    )
  ].join("\n");
}

function generateHtmlWidgetBody(): string
{
  return wrapWithCopyableModifier(
    `<Box dangerouslySetInnerHTML={{ __html: element.value }} className={className} style={style}/>`,
    "element.value"
  );
}

function generateFallbackWidgetBody(_model: ViewKitModel): string
{
  return [
    `  return <Box className={className} style={style}><Code>{JSON.stringify(element)}</Code></Box>;`
  ].join("\n");
}

function generatePolymorphicDispatcher(
  rootName: typeof UI_ELEMENT_ROOT_NAME | typeof ACTION_ELEMENT_ROOT_NAME,
  propName: "element" | "action",
  models: ViewKitModel[]
): string
{
  const componentName = `${rootName}${VIEW_SUFFIX}`;
  const propsTypeName = `${componentName}${PROPS_TYPE_SUFFIX}`;

  const switchExpression = rootName === UI_ELEMENT_ROOT_NAME
    ? `(${propName} as { type: string }).type`
    : `${propName}.type`;

  const switchLines: string[] = [
    `  switch (${switchExpression})`,
    `  {`
  ];

  if (rootName === UI_ELEMENT_ROOT_NAME)
  {
    switchLines.push(`    case "free-form":`);
    switchLines.push(`      return <FreeFormElementView element={(${propName} as any).element} onAction={onAction} className={className ?? (${propName} as any).className} style={style ?? (${propName} as any).style}/>;`);
  }

  for (const model of models)
  {
    const modelViewName = `${model.name}${VIEW_SUFFIX}`;
    switchLines.push(`    case "${model.discriminatorValue}":`);
    switchLines.push(`      return <${modelViewName} ${propName}={${propName} as ${model.name}} onAction={onAction} className={className} style={style}/>;`);
  }

  switchLines.push(`    default:`);
  switchLines.push(`      return null;`);
  switchLines.push(`  }`);

  return generateComponentDefinition(
    componentName,
    propsTypeName,
    propName,
    rootName,
    switchLines.join("\n")
  );
}

function generateRootContainerComponent(rootModel: ViewKitModel): string
{
  const layout = rootModel.uiLayout ?? "card";
  const componentName = `${rootModel.name}${VIEW_SUFFIX}`;
  const propsTypeName = `${componentName}${PROPS_TYPE_SUFFIX}`;
  const propName = uncapitalizeText(rootModel.name);
  const hasActions = rootModel.properties.some((property) => property.name === "actions");

  const propsTypeBlock = [
    `export type ${propsTypeName} =`,
    `{`,
    `  readonly ${propName}: ${rootModel.name};`,
    `  readonly ${RENDERERS_PROP_NAME}?: ${UI_ELEMENT_VIEW_RENDERERS_TYPE_NAME};`,
    `  readonly ${ON_ANCHOR_CLICK_PROP_NAME}?: (event: React.MouseEvent<HTMLAnchorElement>, url: string) => void;`,
    `  readonly ${ON_ACTION_PROP_NAME}?: (action: ${ACTION_ELEMENT_ROOT_NAME}) => void;`,
    `  readonly className?: string;`,
    `  readonly style?: React.CSSProperties;`,
    `};`
  ].join("\n");

  let bodyContent: string;

  if (layout === "repeating-group")
  {
    const actionsSection = hasActions ? [
      ``,
      `      {${propName}.actions && ${propName}.actions.length > 0 && (`,
      `        <Flex gap="xs" justify="flex-end" mt="xs">`,
      `          {${propName}.actions.map((action, actionIndex) => (`,
      `            <${ACTION_ELEMENT_VIEW_NAME} key={actionIndex} action={action} ${ON_ACTION_PROP_NAME}={${ON_ACTION_PROP_NAME}}/>`,
      `          ))}`,
      `        </Flex>`,
      `      )}`
    ] : [];

    bodyContent = [
      `  const context = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
      `  const effectiveRenderers = ${RENDERERS_PROP_NAME} ?? context.${RENDERERS_PROP_NAME};`,
      `  const effectiveOnAnchorClick = ${ON_ANCHOR_CLICK_PROP_NAME} ?? context.${ON_ANCHOR_CLICK_PROP_NAME};`,
      ``,
      `  const content = (`,
      `    <Box className={className} style={{ width: "100%", ...style }}>`,
      `      <Flex direction="column" gap="xs">`,
      `        {${propName}.elements.map((element, elementIndex) => (`,
      `          <${UI_ELEMENT_VIEW_NAME} key={elementIndex} element={element} ${ON_ACTION_PROP_NAME}={${ON_ACTION_PROP_NAME}}/>`,
      `        ))}`,
      `      </Flex>`,
      ...actionsSection,
      `    </Box>`,
      `  );`,
      ``,
      `  if (${RENDERERS_PROP_NAME} || ${ON_ANCHOR_CLICK_PROP_NAME})`,
      `  {`,
      `    return (`,
      `      <${UI_ELEMENT_VIEW_PROVIDER_NAME} ${RENDERERS_PROP_NAME}={effectiveRenderers} ${ON_ANCHOR_CLICK_PROP_NAME}={effectiveOnAnchorClick} ${TEXT_SIZE_PROP_NAME}={context.${TEXT_SIZE_PROP_NAME}}>`,
      `        {content}`,
      `      </${UI_ELEMENT_VIEW_PROVIDER_NAME}>`,
      `    );`,
      `  }`,
      ``,
      `  return content;`
    ].join("\n");
  }
  else
  {
    const hasTitle = rootModel.properties.some((property) => property.name === "title");
    const hasDescription = rootModel.properties.some((property) => property.name === "description");

    const headerSection = hasTitle ? [
      `      <MantineCard.Section inheritPadding py="xs">`,
      `        <Text fw={600} size="sm">{${propName}.title}</Text>`,
      hasDescription ? `        {${propName}.description && <Text size="xs" c="dimmed">{${propName}.description}</Text>}` : ``,
      `      </MantineCard.Section>`,
      ``
    ].filter(Boolean) : [];

    const actionsSection = hasActions ? [
      ``,
      `      {${propName}.actions && ${propName}.actions.length > 0 && (`,
      `        <MantineCard.Section inheritPadding py="xs">`,
      `          <Flex gap="xs" justify="flex-end">`,
      `            {${propName}.actions.map((action, actionIndex) => (`,
      `              <${ACTION_ELEMENT_VIEW_NAME} key={actionIndex} action={action} ${ON_ACTION_PROP_NAME}={${ON_ACTION_PROP_NAME}}/>`,
      `            ))}`,
      `          </Flex>`,
      `        </MantineCard.Section>`,
      `      )}`
    ] : [];

    bodyContent = [
      `  const context = ${USE_UI_ELEMENT_VIEW_CONTEXT_NAME}();`,
      `  const effectiveRenderers = ${RENDERERS_PROP_NAME} ?? context.${RENDERERS_PROP_NAME};`,
      `  const effectiveOnAnchorClick = ${ON_ANCHOR_CLICK_PROP_NAME} ?? context.${ON_ANCHOR_CLICK_PROP_NAME};`,
      ``,
      `  const content = (`,
      `    <MantineCard shadow="xs" padding="sm" radius="md" withBorder className={className} style={style}>`,
      ...headerSection,
      `      <Flex direction="column" gap="xs" my="xs">`,
      `        {${propName}.elements.map((element, elementIndex) => (`,
      `          <${UI_ELEMENT_VIEW_NAME} key={elementIndex} element={element} ${ON_ACTION_PROP_NAME}={${ON_ACTION_PROP_NAME}}/>`,
      `        ))}`,
      `      </Flex>`,
      ...actionsSection,
      `    </MantineCard>`,
      `  );`,
      ``,
      `  if (${RENDERERS_PROP_NAME} || ${ON_ANCHOR_CLICK_PROP_NAME})`,
      `  {`,
      `    return (`,
      `      <${UI_ELEMENT_VIEW_PROVIDER_NAME} ${RENDERERS_PROP_NAME}={effectiveRenderers} ${ON_ANCHOR_CLICK_PROP_NAME}={effectiveOnAnchorClick} ${TEXT_SIZE_PROP_NAME}={context.${TEXT_SIZE_PROP_NAME}}>`,
      `        {content}`,
      `      </${UI_ELEMENT_VIEW_PROVIDER_NAME}>`,
      `    );`,
      `  }`,
      ``,
      `  return content;`
    ].join("\n");
  }

  const componentFunctionBlock = [
    `export function ${componentName}({ ${propName}, ${RENDERERS_PROP_NAME}, ${ON_ANCHOR_CLICK_PROP_NAME}, ${ON_ACTION_PROP_NAME}, className, style }: ${propsTypeName}): ReactNode`,
    `{`,
    bodyContent,
    `}`
  ].join("\n");

  return `${propsTypeBlock}\n\n${componentFunctionBlock}`;
}

function filterUsedImports(imports: readonly string[], bodyContent: string): string[]
{
  return imports.filter(importSpecifier =>
  {
    const aliasTokens = importSpecifier.split(/\s+as\s+/);
    const localIdentifier = aliasTokens[aliasTokens.length - 1].trim();
    return new RegExp(`\\b${localIdentifier}\\b`).test(bodyContent);
  });
}

export function generateReactCode(spec: GrammarSpec): string
{
  const writer = new CodeWriter({ indentSize: 2 });

  writer.writeLines(createGeneratedFileHeader("//"));
  writer.blankLine();

  const componentBlocks: string[] = [
    generateStyleConstants(),
    generateElementRendererContext(),
    generateUiElementViewRenderers(spec),
    generateUiElementViewContextAndProvider(),
    generateCopyableWrapper(),
    generateTableCellAlignHelpers(),
    generateCharacterTruncateHelper(),
    generateRatioFormatterHelper(),
    generateTimestampFormatterHelper(),
    ...spec.uiElements.map(elementModel => generateUiElementComponent(elementModel)),
    generateFreeFormElementComponent(),
    ...spec.actionElements.map(actionModel => generateActionElementComponent(actionModel)),
    generatePolymorphicDispatcher(ACTION_ELEMENT_ROOT_NAME, "action", spec.actionElements),
    generatePolymorphicDispatcher(UI_ELEMENT_ROOT_NAME, "element", spec.uiElements),
    ...spec.rootModels.map(rootModel => generateRootContainerComponent(rootModel))
  ];

  const bodyContent = componentBlocks.join("\n\n");
  const usedMantineImports = filterUsedImports(MANTINE_IMPORTS, bodyContent);
  const usedTablerIconImports = filterUsedImports(TABLER_ICON_IMPORTS, bodyContent);
  const usedTypeImports = filterUsedImports(computeTypeScriptImports(spec), bodyContent);

  const headerLines: string[] = [
    `import React, { ReactNode } from "react";`,
    ...(usedMantineImports.length > 0 ? [
      `import {`,
      usedMantineImports.map(importName => `  ${importName}`).join(",\n"),
      `} from "@mantine/core";`
    ] : []),
    ...(usedTablerIconImports.length > 0 ? [
      `import {`,
      usedTablerIconImports.map(iconName => `  ${iconName}`).join(",\n"),
      `} from "@tabler/icons-react";`
    ] : []),
    ...(usedTypeImports.length > 0 ? [
      ``,
      `import {`,
      usedTypeImports.map(typeName => `  ${typeName}`).join(",\n"),
      `} from "${SHARED_CORE_PACKAGE}";`
    ] : [])
  ];

  writer.writeLines(headerLines);
  writer.blankLine();

  for (const block of componentBlocks)
  {
    writer.writeLine(block);
    writer.blankLine();
  }

  return writer.toString();
}
