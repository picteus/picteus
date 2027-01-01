import { ReactElement } from "react";
import { Badge, Group } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { ImageService } from "app/services";

import { formatCountRangeHint, type ImagePickerConstraintsType } from "../../ImagePickerUtils.ts";


type ImagePickerConstraintBadgesPropsType =
  {
    readonly constraints?: ImagePickerConstraintsType;
    readonly size?: "xs" | "sm";
    readonly withFormatsPrefix?: boolean;
    readonly isInline?: boolean;
  };

export default function ImagePickerConstraintBadges({
  constraints,
  size = "xs",
  withFormatsPrefix = false,
  isInline = false
}: ImagePickerConstraintBadgesPropsType): ReactElement | null
{
  const [ t ] = useTranslation();
  const countRangeHint = formatCountRangeHint(constraints?.countRange, t);
  const formatsLabel = ImageService.formatAcceptedFormatsList(constraints?.acceptedFormats);

  if (countRangeHint === undefined && formatsLabel === undefined)
  {
    return null;
  }

  return (
    <Group gap={6} align="center" display={isInline === true ? "inline-flex" : undefined}>
      {countRangeHint !== undefined && (
        <Badge variant="light" color="gray" size={size} radius="sm">
          {countRangeHint}
        </Badge>
      )}
      {formatsLabel !== undefined && (
        <Badge variant="light" color="blue" size={size} radius="sm">
          {withFormatsPrefix === true
            ? t("imagePicker.constraintFormats", { formats: formatsLabel })
            : formatsLabel}
        </Badge>
      )}
    </Group>
  );
}
