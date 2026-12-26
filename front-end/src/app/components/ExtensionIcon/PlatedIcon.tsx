import { type ReactElement, useState } from "react";
import { Flex, Image, Text } from "@mantine/core";

import { IconSizeType } from "types";
import Common from "../Common/Common.ts";
import { extractExtensionInitial, pickExtensionTileColor } from "./extensionIconUtils.ts";


type PlatedIconPropsType = {
  readonly imageSrc: string | undefined;
  readonly size: IconSizeType;
  readonly fallbackLabel: string;
  readonly fallbackColorKey: string;
};

export default function PlatedIcon({
  imageSrc,
  size,
  fallbackLabel,
  fallbackColorKey
}: PlatedIconPropsType): ReactElement
{
  const [ failedImageSrc, setFailedImageSrc ] = useState<string | undefined>(undefined);

  const edge = Common.IconFromStringToNumberSize(size) ?? Common.IconXSmallSize;
  const radius = edge * 0.25;
  const padding = edge * 0.125;
  const shouldShowLetterTile = imageSrc === undefined || imageSrc.trim().length === 0 || failedImageSrc === imageSrc;

  if (shouldShowLetterTile === true)
  {
    return (
      <Flex
        w={edge}
        h={edge}
        miw={edge}
        align="center"
        justify="center"
        bdrs={radius}
        bg={`var(--mantine-color-${pickExtensionTileColor(fallbackColorKey)}-filled)`}
        flex="0 0 auto"
      >
        <Text c="white" fw={700} fz={Math.round(edge * 0.55)} lh={1}>
          {extractExtensionInitial(fallbackLabel, fallbackColorKey)}
        </Text>
      </Flex>
    );
  }

  return (
    <Flex
      w={edge}
      h={edge}
      miw={edge}
      p={padding}
      align="center"
      justify="center"
      bdrs={radius}
      bg="var(--picteus-icon-plate)"
      bd="1px solid var(--mantine-color-default-border)"
      flex="0 0 auto"
    >
      <Image
        src={imageSrc}
        w="100%"
        h="100%"
        fit="contain"
        onError={() => setFailedImageSrc(imageSrc)}
      />
    </Flex>
  );
}
