import { isMainThread } from "node:worker_threads";

import { ClassConstructor, ClassTransformOptions, plainToInstance } from "class-transformer";


export function plainToInstanceViaJSON<T>(aClass: ClassConstructor<T>, entity: object): T
{
  // Taken from https://medium.com/ayuth/proper-way-to-create-response-dto-in-nest-js-2d58b9e42bf9
  const options: ClassTransformOptions =
    {
      strategy: "excludeAll",
      excludeExtraneousValues: true,
      ignoreDecorators: true
    };
  return plainToInstance<T, object>(aClass, entity, options);
}

export function stringify(object: Record<string, any>, indent: boolean = true): string
{
  return indent === false ? JSON.stringify(object) : JSON.stringify(object, (_key, value) => value, 2);
}

export function isPlainRecord(value: unknown): value is Record<string, unknown>
{
  return value !== null && typeof value === "object" && Array.isArray(value) === false;
}

export function deepCopy<T = Record<string, any>>(object: Record<string, any>): T
{
  return JSON.parse(JSON.stringify(object));
}

export function canonicalizeJson(value: unknown, orderedObjectKeys?: ReadonlySet<string>): string
{
  function serialize(currentValue: unknown, shouldPreserveKeyOrder: boolean): string
  {
    if (currentValue === null || currentValue === undefined)
    {
      return "null";
    }
    if (Array.isArray(currentValue) === true)
    {
      return `[${currentValue.map(item => serialize(item, false)).join(",")}]`;
    }
    if (typeof currentValue === "object")
    {
      const record = currentValue as Record<string, unknown>;
      const definedKeys = Object.keys(record).filter(key => record[key] !== undefined);
      const keys = shouldPreserveKeyOrder === true ? definedKeys : definedKeys.sort();
      return `{${keys.map(key => `${JSON.stringify(key)}:${serialize(record[key], orderedObjectKeys?.has(key) === true)}`).join(",")}}`;
    }
    return JSON.stringify(currentValue);
  }

  return serialize(value, false);
}

export function checkIsMainThread(): void
{
  if (isMainThread === false)
  {
    throw new Error("Cannot access to the instance from the non-main thread!");
  }
}

export function checkIsWorkerThread(): void
{
  if (isMainThread === true)
  {
    throw new Error("Cannot access to the instance from the main thread!");
  }
}
