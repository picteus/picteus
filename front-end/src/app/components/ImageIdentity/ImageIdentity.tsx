import { type ReactElement } from "react";
import { Flex, Stack, Text, Tooltip } from "@mantine/core";

import { type ImageOrSummary } from "types";
import ImageSubtitle from "../ImageSubtitle/ImageSubtitle.tsx";
import ImageThumbnail from "../ImageThumbnail/ImageThumbnail.tsx";


const NAME_TOOLTIP_OPEN_DELAY_IN_MILLISECONDS = 300;

const IMAGE_IDENTITY_SIZES =
  {
    sm:
      {
        edge: 36,
        fit: "cover" as const,
        isFramed: false,
        gap: "sm" as const,
        nameSize: "sm" as const
      },
    md:
      {
        edge: 56,
        fit: "cover" as const,
        isFramed: false,
        gap: "sm" as const,
        nameSize: "sm" as const
      },
    lg:
      {
        edge: 200,
        fit: "contain" as const,
        isFramed: true,
        gap: "xs" as const,
        nameSize: "xs" as const
      }
  } as const;

type ImageIdentitySizeType = keyof typeof IMAGE_IDENTITY_SIZES;

type ImageIdentityPropsType =
  {
    readonly image: ImageOrSummary;
    readonly size?: ImageIdentitySizeType;
    readonly orientation?: "horizontal" | "vertical";
    readonly withFormat?: boolean;
    readonly withWeight?: boolean;
    readonly withRatio?: boolean;
    readonly withNameTooltip?: boolean;
  };

export default function ImageIdentity({
  image,
  size = "sm",
  orientation = "horizontal",
  withFormat = true,
  withWeight = true,
  withRatio = false,
  withNameTooltip = false
}: ImageIdentityPropsType): ReactElement
{
  const preset = IMAGE_IDENTITY_SIZES[size];

  const thumbnail = preset.isFramed === true ? (
    <Flex
      w={preset.edge}
      h={preset.edge}
      flex={`0 0 ${preset.edge}px`}
      align="center"
      justify="center"
      bdrs="md"
      bd="1px solid var(--mantine-color-default-border)"
      bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-6))"
      style={{ overflow: "hidden" }}
    >
      <ImageThumbnail
        imageOrUrl={image}
        edge={preset.edge}
        fit={preset.fit}
        radius={0}
      />
    </Flex>
  ) : (
    <ImageThumbnail
      imageOrUrl={image}
      edge={preset.edge}
      fit={preset.fit}
      withBorder={true}
    />
  );

  const nameElement = (
    <Text size={preset.nameSize} fw={500} truncate="end">
      {image.name}
    </Text>
  );

  const metadata = (
    <Stack gap={2} miw={0} flex={orientation === "horizontal" ? 1 : undefined}>
      {withNameTooltip === true ? (
        <Tooltip
          label={image.name}
          position="bottom"
          openDelay={NAME_TOOLTIP_OPEN_DELAY_IN_MILLISECONDS}
          withArrow={true}
        >
          {nameElement}
        </Tooltip>
      ) : (
        nameElement
      )}
      <Text size="xs" c="dimmed" truncate="end">
        <ImageSubtitle
          image={image}
          withFormat={withFormat}
          withWeight={withWeight}
          withRatio={withRatio}
        />
      </Text>
    </Stack>
  );

  if (orientation === "vertical")
  {
    return (
      <Stack
        gap={preset.gap}
        w={preset.isFramed === true ? preset.edge : undefined}
        miw={0}
      >
        {thumbnail}
        {metadata}
      </Stack>
    );
  }

  return (
    <Flex align="center" gap={preset.gap} wrap="nowrap" miw={0} flex={1}>
      {thumbnail}
      {metadata}
    </Flex>
  );
}
