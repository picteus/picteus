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

export function deepCopy<T = Record<string, any>>(object: Record<string, any>): T
{
  return JSON.parse(JSON.stringify(object));
}

export function canonicalizeJson(value: unknown): string
{
  if (value === null || value === undefined)
  {
    return "null";
  }
  if (Array.isArray(value) === true)
  {
    return `[${value.map(item => canonicalizeJson(item)).join(",")}]`;
  }
  if (typeof value === "object")
  {
    const record = value as Record<string, unknown>;
    const sortedKeys = Object.keys(record).filter(key => record[key] !== undefined).sort();
    return `{${sortedKeys.map(key => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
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
