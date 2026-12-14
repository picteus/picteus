import { DecoratorContext, Model, Program } from "@typespec/compiler";

import { PICTEUS_NAMESPACE } from "../common.js";


export const namespace = `${PICTEUS_NAMESPACE}.Intents`;

export type IntentAudience = "frontEnd" | "backEnd";

const intentAudiences = new WeakMap<Model, IntentAudience>();
const intentModels = new WeakSet<Model>();

export function $intent(_context: DecoratorContext, target: Model): void
{
  intentModels.add(target);
}

export function $frontEndIntent(_context: DecoratorContext, target: Model): void
{
  intentAudiences.set(target, "frontEnd");
  intentModels.add(target);
}

export function $backEndIntent(_context: DecoratorContext, target: Model): void
{
  intentAudiences.set(target, "backEnd");
  intentModels.add(target);
}

export function isIntent(_program: Program, target: Model): boolean
{
  return intentModels.has(target) || intentAudiences.has(target);
}

export function getIntentAudience(_program: Program, target: Model): IntentAudience | undefined
{
  return intentAudiences.get(target);
}

