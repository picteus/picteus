import { type ReactElement } from "react";
import { Box, SimpleGrid } from "@mantine/core";

import { AiModelGenerationInputSlot, AssetKind } from "@picteus/ws-client";

import ImagePickerField from "../../../../../ImagePickerField/ImagePickerField.tsx";


type GenerationInputSlotsPropsType =
  {
    readonly slots: readonly AiModelGenerationInputSlot[];
    readonly slotImageIds: Readonly<Record<string, string[]>>;
    readonly onSlotChange: (slotId: string, maximumCount: number, imageIds: string[]) => void;
  };

export default function GenerationInputSlots({
  slots,
  slotImageIds,
  onSlotChange
}: GenerationInputSlotsPropsType): ReactElement | null
{
  if (slots.length === 0)
  {
    return null;
  }

  function renderSlot(slot: AiModelGenerationInputSlot): ReactElement
  {
    return (
      <ImagePickerField
        key={slot.id}
        label={slot.label}
        description={slot.description}
        required={slot.minimumCount > 0}
        constraints={{
          countRange: { minimum: slot.minimumCount, maximum: slot.maximumCount },
          acceptedFormats: slot.acceptedAssets?.find(asset => asset.kind === AssetKind.Image)?.formats
        }}
        value={slotImageIds[slot.id] ?? []}
        onChange={imageIds => onSlotChange(slot.id, slot.maximumCount, imageIds)}
      />
    );
  }

  if (slots.length === 1)
  {
    return renderSlot(slots[0]);
  }

  return (
    <SimpleGrid cols={slots.length} spacing="sm">
      {slots.map(slot => (
        <Box key={slot.id} miw={0}>
          {renderSlot(slot)}
        </Box>
      ))}
    </SimpleGrid>
  );
}
