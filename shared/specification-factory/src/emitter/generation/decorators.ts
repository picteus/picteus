import { DecoratorContext, EnumMember, Program } from "@typespec/compiler";

import { PICTEUS_NAMESPACE } from "../common.js";


export const namespace = `${PICTEUS_NAMESPACE}.Generation`;

export const GENERATION_PARAMETER_JSON_SCHEMA_TYPES = [ "string", "integer", "number", "boolean" ] as const;

export type GenerationParameterJsonSchemaType = typeof GENERATION_PARAMETER_JSON_SCHEMA_TYPES[number];

const roleSchemaTypes = new WeakMap<EnumMember, GenerationParameterJsonSchemaType>();
const roleMinimums = new WeakMap<EnumMember, number>();
const roleExclusiveMinimums = new WeakMap<EnumMember, number>();
const rolePatterns = new WeakMap<EnumMember, string>();

export function $supportedJsonSchemaType(
  _context: DecoratorContext,
  target: EnumMember,
  schemaType: GenerationParameterJsonSchemaType
): void
{
  roleSchemaTypes.set(target, schemaType);
}

export function $roleMinimum(_context: DecoratorContext, target: EnumMember, value: number): void
{
  roleMinimums.set(target, value);
}

export function $roleExclusiveMinimum(_context: DecoratorContext, target: EnumMember, value: number): void
{
  roleExclusiveMinimums.set(target, value);
}

export function $rolePattern(_context: DecoratorContext, target: EnumMember, pattern: string): void
{
  rolePatterns.set(target, pattern);
}

export function getSupportedJsonSchemaType(
  _program: Program,
  target: EnumMember
): GenerationParameterJsonSchemaType | undefined
{
  return roleSchemaTypes.get(target);
}

export function getRoleMinimum(_program: Program, target: EnumMember): number | undefined
{
  return roleMinimums.get(target);
}

export function getRoleExclusiveMinimum(_program: Program, target: EnumMember): number | undefined
{
  return roleExclusiveMinimums.get(target);
}

export function getRolePattern(_program: Program, target: EnumMember): string | undefined
{
  return rolePatterns.get(target);
}
