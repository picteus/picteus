const LETTER_TILE_COLORS: readonly string[] = [
  "blue",
  "indigo",
  "violet",
  "grape",
  "pink",
  "red",
  "orange",
  "teal",
  "cyan",
  "green"
];

export function pickExtensionTileColor(extensionId: string): string
{
  let hash = 0;
  for (let index = 0; index < extensionId.length; index += 1)
  {
    hash = ((hash * 31) + extensionId.charCodeAt(index)) >>> 0;
  }
  return LETTER_TILE_COLORS[hash % LETTER_TILE_COLORS.length];
}

export function extractExtensionInitial(displayName: string, extensionId: string): string
{
  const candidate = displayName.trim().length > 0 ? displayName.trim() : extensionId.trim();
  const alphanumericMatch = candidate.match(/[A-Za-z0-9]/);
  if (alphanumericMatch !== null)
  {
    return alphanumericMatch[0].toUpperCase();
  }
  if (candidate.length > 0)
  {
    return candidate.charAt(0).toUpperCase();
  }
  return "?";
}
