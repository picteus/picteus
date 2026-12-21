import React, { useState } from "react";

import { reorderItems } from "./reorderItems.ts";


export type DragReorderResultType<T> =
  {
    readonly draggedIndex: number | null;
    readonly dragOverIndex: number | null;
    readonly handleDragStart: (event: React.DragEvent<HTMLDivElement>, index: number) => void;
    readonly handleDragOver: (event: React.DragEvent<HTMLDivElement>, index: number) => void;
    readonly handleDragLeave: () => void;
    readonly handleDrop: (event: React.DragEvent<HTMLDivElement>, targetIndex: number, items: readonly T[]) => void;
    readonly handleDragEnd: () => void;
  };

export default function useDragReorder<T>(
  onReorder: (reorderedItems: T[]) => void,
  shouldStopPropagation = false
): DragReorderResultType<T>
{
  const [ draggedIndex, setDraggedIndex ] = useState<number | null>(null);
  const [ dragOverIndex, setDragOverIndex ] = useState<number | null>(null);

  function handleDragStart(event: React.DragEvent<HTMLDivElement>, index: number): void
  {
    if (shouldStopPropagation === true)
    {
      event.stopPropagation();
    }
    setDraggedIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", `${index}`);
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>, index: number): void
  {
    if (draggedIndex === null)
    {
      return;
    }
    event.preventDefault();
    if (shouldStopPropagation === true)
    {
      event.stopPropagation();
    }
    event.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index)
    {
      setDragOverIndex(index);
    }
  }

  function handleDragLeave(): void
  {
    setDragOverIndex(null);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>, targetIndex: number, items: readonly T[]): void
  {
    if (draggedIndex === null)
    {
      return;
    }
    event.preventDefault();
    if (shouldStopPropagation === true)
    {
      event.stopPropagation();
    }
    if (draggedIndex !== targetIndex)
    {
      onReorder(reorderItems(items, draggedIndex, targetIndex));
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  function handleDragEnd(): void
  {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  return {
    draggedIndex,
    dragOverIndex,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd
  };
}
