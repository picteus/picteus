import { DecoratorContext, Enum, Model, Namespace, Program, Union } from "@typespec/compiler";

import { PICTEUS_NAMESPACE } from "../common.js";


export const namespace = `${PICTEUS_NAMESPACE}.Sdk`;

export type PythonModelKind = "typedDict" | "dataclass";

export interface OpenApiSourceMetadata
{

  readonly tsImportPath: string;
  readonly pyImportModule: string;
  readonly backEndImportPath?: string;

}

const openApiSources = new WeakMap<Namespace, OpenApiSourceMetadata>();
const openApiModels = new WeakSet<Model>();
const pythonModelKinds = new WeakMap<Model, PythonModelKind>();
const internalDeclarations = new WeakSet<Model | Enum | Union>();
const backEndWireDeclarations = new WeakSet<Model | Enum | Union>();

export function $openApiSource(
  _context: DecoratorContext,
  target: Namespace,
  tsImportPath: string,
  pyImportModule: string,
  backEndImportPath?: string
): void
{
  openApiSources.set(target, { tsImportPath, pyImportModule, backEndImportPath });
}

export function $openApiModel(_context: DecoratorContext, target: Model): void
{
  openApiModels.add(target);
}

export function $pythonKind(_context: DecoratorContext, target: Model, kind: PythonModelKind): void
{
  pythonModelKinds.set(target, kind);
}

export function $internalOnly(_context: DecoratorContext, target: Model | Enum | Union): void
{
  internalDeclarations.add(target);
}

export function $backEndWire(_context: DecoratorContext, target: Model | Enum | Union): void
{
  backEndWireDeclarations.add(target);
}

export function getOpenApiSource(_program: Program, target: Namespace): OpenApiSourceMetadata | undefined
{
  return openApiSources.get(target);
}

export function isOpenApiModel(_program: Program, target: Model): boolean
{
  return openApiModels.has(target);
}

export function getPythonKind(_program: Program, target: Model): PythonModelKind | undefined
{
  return pythonModelKinds.get(target);
}

export function isInternal(_program: Program, target: Model | Enum | Union): boolean
{
  return internalDeclarations.has(target);
}

export function isBackEndWire(_program: Program, target: Model | Enum | Union): boolean
{
  return backEndWireDeclarations.has(target);
}
