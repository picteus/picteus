import { type ReactElement } from "react";
import { Center, type MantineRadius, Stack, Text } from "@mantine/core";
import { IconPhotoOff } from "@tabler/icons-react";

import Common from "../Common/Common.ts";

import variables from "assets/style/variablesExport.module.scss";


type ImageErrorPlaceholderSizeType = "xs" | "sm" | "md" | "lg";

const ICON_SIZE_BY_VARIANT: Readonly<Record<ImageErrorPlaceholderSizeType, number>> = {
  xs: 16,
  sm: 20,
  md: 28,
  lg: 40
};

type ImageErrorPlaceholderPropsType = {
  readonly size?: ImageErrorPlaceholderSizeType;
  readonly title?: string;
  readonly description?: string;
  readonly caption?: string;
  readonly width?: number | string;
  readonly height?: number | string;
  readonly radius?: MantineRadius;
  readonly withBorder?: boolean;
};

export default function ImageErrorPlaceholder({
  size = "sm",
  title,
  description,
  caption,
  width = "100%",
  height = "100%",
  radius = variables.imageRadius,
  withBorder = true
}: ImageErrorPlaceholderPropsType): ReactElement
{
  const isLarge = size === "lg";
  const paddingX = size === "xs" ? 0 : (isLarge === true ? "md" : "xs");

  return (
    <Center
      w={width}
      h={height}
      flex={width === "100%" ? undefined : "0 0 auto"}
      bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
      bd={withBorder === true ? "1px solid var(--mantine-color-default-border)" : undefined}
      bdrs={radius}
    >
      <Stack align="center" gap={isLarge === true ? "xs" : 4} px={paddingX} maw={isLarge === true ? 420 : "100%"}>
        <IconPhotoOff
          size={ICON_SIZE_BY_VARIANT[size]}
          stroke={Common.IconStrokeSize}
          color="var(--mantine-color-dimmed)"
        />
        {title !== undefined && (
          <Text size={isLarge === true ? "sm" : "xs"} fw={isLarge === true ? 500 : undefined} c="red" ta="center">
            {title}
          </Text>
        )}
        {description !== undefined && (
          <Text size="xs" c="dimmed" ta="center">
            {description}
          </Text>
        )}
        {caption !== undefined && (
          <Text size="xs" c="dimmed" ta="center" lineClamp={1} maw="100%">
            {caption}
          </Text>
        )}
      </Stack>
    </Center>
  );
}
