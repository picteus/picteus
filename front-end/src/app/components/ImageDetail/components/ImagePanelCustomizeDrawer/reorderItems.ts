export function reorderItems<T>(items: readonly T[], fromIndex: number, toIndex: number): T[]
{
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length)
  {
    return [ ...items ];
  }

  const updated = [ ...items ];
  const [ movedItem ] = updated.splice(fromIndex, 1);
  updated.splice(toIndex, 0, movedItem);
  return updated;
}

export function mergeReorderedIds(reorderedIds: readonly string[], existingIds: readonly string[]): string[]
{
  const remainingIds = existingIds.filter(id => reorderedIds.includes(id) === false);
  return [ ...reorderedIds, ...remainingIds ];
}

export function cloneSectionExtensionMap(
  source: Readonly<Record<string, readonly string[]>>,
  shouldOmitEmpty = false
): Record<string, string[]>
{
  const result: Record<string, string[]> = {};
  for (const [ sectionId, extensionIds ] of Object.entries(source))
  {
    if (shouldOmitEmpty === false || extensionIds.length > 0)
    {
      result[sectionId] = [ ...extensionIds ];
    }
  }
  return result;
}
