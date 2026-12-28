import { PrismaClient } from ".prisma/client";

import { logger } from "../../logger";


type JsonPrimitive = string | number | boolean | null;
type JsonArray = JsonValue[];
export type JsonValue = JsonPrimitive | JsonArray | LegacyViewKitNode;

interface LegacyViewKitNode
{

  type?: string;
  representation?: string;
  variant?: string;
  tone?: string;
  language?: string;
  content?: string;
  value?: JsonValue;
  modifiers?: Record<string, JsonValue | undefined>;
  [key: string]: JsonValue | undefined;

}

export type DatabaseDataMigrationHandler = (prismaClient: PrismaClient) => Promise<void>;

function isLegacyViewKitNode(value: JsonValue | undefined): value is LegacyViewKitNode
{
  return typeof value === "object" && value !== null && Array.isArray(value) === false;
}

/**
 * Recursively migrates a serialized ViewKit JSON tree in place:
 * - `type: "identifier"` -> `type: "string"`, `representation: "token"`, `modifiers.monospace: true`
 * - `type: "string" | "strings"` with `representation: "chip"` -> `representation: "badge"`
 * - `type: "boolean"` with `variant` -> `tone`
 * - `type: "xml" | "json"` -> `type: "code"`, `language: "xml" | "json"`
 * - `type: "string-code"` -> `type: "code"`
 * - `type: "markdown" | "html"` with `content` -> `value`
 *
 * Returns `true` if any node in the tree was modified.
 */
export function migrateViewKitJsonNode(node: JsonValue | undefined): boolean
{
  if (Array.isArray(node) === true)
  {
    let hasChanged = false;
    for (const item of node)
    {
      if (migrateViewKitJsonNode(item) === true)
      {
        hasChanged = true;
      }
    }
    return hasChanged;
  }

  if (isLegacyViewKitNode(node) === false)
  {
    return false;
  }

  let hasChanged = false;

  if (node.type === "identifier")
  {
    node.type = "string";
    node.representation = "token";
    const existingModifiers = isLegacyViewKitNode(node.modifiers) ? node.modifiers : {};
    node.modifiers = { ...existingModifiers, monospace: true };
    hasChanged = true;
  }
  else if ((node.type === "string" || node.type === "strings") && node.representation === "chip")
  {
    node.representation = "badge";
    hasChanged = true;
  }
  else if (node.type === "boolean" && node.variant !== undefined)
  {
    if (node.tone === undefined)
    {
      node.tone = node.variant;
    }
    delete node.variant;
    hasChanged = true;
  }
  else if (node.type === "xml" || node.type === "json")
  {
    node.language = node.type;
    node.type = "code";
    hasChanged = true;
  }
  else if (node.type === "string-code")
  {
    node.type = "code";
    hasChanged = true;
  }
  else if ((node.type === "markdown" || node.type === "html") && node.content !== undefined)
  {
    if (node.value === undefined)
    {
      node.value = node.content;
    }
    delete node.content;
    hasChanged = true;
  }

  for (const childValue of Object.values(node))
  {
    if (migrateViewKitJsonNode(childValue) === true)
    {
      hasChanged = true;
    }
  }

  return hasChanged;
}

async function migrateViewKitUiFeatures(prismaClient: PrismaClient): Promise<void>
{
  const candidates = await prismaClient.imageFeature.findMany({
    where: {
      format: "ui",
      stringValue: { not: null },
      OR: [
        { stringValue: { contains: "\"identifier\"" } },
        { stringValue: { contains: "\"chip\"" } },
        { stringValue: { contains: "\"xml\"" } },
        { stringValue: { contains: "\"json\"" } },
        { stringValue: { contains: "\"string-code\"" } },
        { stringValue: { contains: "\"content\"" } },
        { stringValue: { contains: "\"variant\"" } }
      ]
    },
    select: {
      id: true,
      stringValue: true
    }
  });

  if (candidates.length === 0)
  {
    logger.debug("No legacy ViewKit UI features found to migrate");
    return;
  }

  const updates: { readonly id: number; readonly stringValue: string }[] = [];
  for (const feature of candidates)
  {
    if (feature.stringValue === null)
    {
      continue;
    }
    try
    {
      const parsed = JSON.parse(feature.stringValue) as JsonValue;
      if (migrateViewKitJsonNode(parsed) === true)
      {
        updates.push({ id: feature.id, stringValue: JSON.stringify(parsed) });
      }
    }
    catch (error)
    {
      logger.warn(`Skipping ViewKit migration for ImageFeature #${feature.id} due to invalid JSON: ${String(error)}`);
    }
  }

  if (updates.length === 0)
  {
    return;
  }

  logger.info(`Migrating ${updates.length} legacy ViewKit UI feature(s) in ImageFeature`);
  await prismaClient.$transaction(
    updates.map(update => prismaClient.imageFeature.update({
      where: { id: update.id },
      data: { stringValue: update.stringValue }
    }))
  );
}

/**
 * Registry of TypeScript data migrations keyed by Prisma migration directory name.
 */
export const REGULAR_DATABASE_MIGRATIONS = new Map<string, DatabaseDataMigrationHandler>([
  [ "20261228100000", migrateViewKitUiFeatures ]
]);
