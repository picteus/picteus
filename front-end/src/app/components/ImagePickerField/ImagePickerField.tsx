import { ReactElement, ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { ActionIcon, Badge, Box, Button, Group, Input, Paper, Text, Tooltip } from "@mantine/core";
import { randomId } from "@mantine/hooks";
import { IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { useActionModalContext, useModalContext } from "app/context";
import { useImageSummariesByIds } from "app/hooks";
import { ImageService } from "app/services";

import { EntityIcons } from "../AppIcons/AppIcons.ts";
import Common from "../Common/Common.ts";
import ImagePicker from "../ImagePicker/ImagePicker.tsx";
import { ImagePickerConstraintBadges } from "../ImagePicker/components";
import {
  formatCountRangeHint,
  type ImagePickerConstraintsType,
  isSingleImageSelection
} from "../ImagePicker/ImagePickerUtils.ts";
import ImageThumbnail from "../ImageThumbnail/ImageThumbnail.tsx";
import style from "./ImagePickerField.module.scss";


type ImagePickerFieldPropsType = {
  readonly id?: string;
  readonly label?: string;
  readonly description?: string;
  readonly error?: string;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly constraints?: ImagePickerConstraintsType;
  readonly value: readonly string[];
  readonly pickerTitle?: string;
  readonly onChange: (imageIds: string[]) => void;
  readonly onBlur?: () => void;
  readonly onFocus?: () => void;
};

const MAX_VISIBLE_MINI_THUMBS = 5;
const MINI_THUMB_HEIGHT = 48;
const MINI_THUMB_REQUEST_EDGE = 96;

export default function ImagePickerField({
  id,
  label,
  description,
  error,
  required = false,
  disabled = false,
  constraints,
  value,
  pickerTitle,
  onChange,
  onBlur,
  onFocus
}: ImagePickerFieldPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const openModalOverlay = modalContext?.openOverlay;
  const { addModal, removeModal } = useActionModalContext();

  const closeOverlayRef = useRef<(() => void) | null>(null);
  const fallbackModalIdRef = useRef<string | null>(null);
  const ImageIcon = EntityIcons.image;

  const countRange = constraints?.countRange;
  const isSingle = isSingleImageSelection(countRange);
  const countRangeHint = formatCountRangeHint(countRange, t);
  const formatsLabel = ImageService.formatAcceptedFormatsList(constraints?.acceptedFormats);

  const visibleIds = useMemo<string[]>(
    () => value.slice(0, MAX_VISIBLE_MINI_THUMBS),
    [ value ]
  );

  const { summaries: visibleSummaries, isLoading: isLoadingVisibleSummaries } = useImageSummariesByIds(visibleIds, {
    scope: "fieldSelected"
  });

  const dismissPicker = useCallback((): void =>
  {
    if (closeOverlayRef.current !== null)
    {
      const closeOverlay = closeOverlayRef.current;
      closeOverlayRef.current = null;
      closeOverlay();
    }
    if (fallbackModalIdRef.current !== null)
    {
      const modalIdToRemove = fallbackModalIdRef.current;
      fallbackModalIdRef.current = null;
      removeModal(modalIdToRemove);
    }
  }, [ removeModal ]);

  const closePicker = useCallback((): void =>
  {
    dismissPicker();
    onBlur?.();
  }, [ dismissPicker, onBlur ]);

  const openPicker = useCallback((): void =>
  {
    if (disabled === true)
    {
      return;
    }

    onFocus?.();

    const handleCancel = (): void =>
    {
      closePicker();
    };

    const handleConfirm = (selectedIds: string[]): void =>
    {
      closePicker();
      onChange(selectedIds);
    };

    const resolvedTitle = pickerTitle ?? label ?? (
      isSingle === true
        ? t("imagePicker.defaultTitleSingle")
        : t("imagePicker.defaultTitleMultiple")
    );

    const pickerContent = (
      <ImagePicker
        initialSelectedIds={value}
        constraints={constraints}
        onCancel={handleCancel}
        onConfirm={handleConfirm}
      />
    );

    if (openModalOverlay !== undefined)
    {
      closeOverlayRef.current = openModalOverlay({
        title: resolvedTitle,
        content: pickerContent,
        onCancel: handleCancel
      });
      return;
    }

    const modalId = randomId();
    fallbackModalIdRef.current = modalId;
    addModal({
      id: modalId,
      size: "l",
      isFullHeight: true,
      icon: { icon: <ImageIcon stroke={Common.IconStrokeSize}/> },
      title: resolvedTitle,
      body: pickerContent,
      onBeforeClose: (): void =>
      {
        fallbackModalIdRef.current = null;
        onBlur?.();
      }
    });
  }, [
    disabled,
    onFocus,
    closePicker,
    onChange,
    isSingle,
    constraints,
    value,
    pickerTitle,
    openModalOverlay,
    addModal,
    label,
    t,
    onBlur
  ]);

  useEffect(() =>
  {
    return (): void =>
    {
      dismissPicker();
    };
  }, [ dismissPicker ]);

  const handleRemoveImage = useCallback((imageId: string): void =>
  {
    if (disabled === true)
    {
      return;
    }
    onChange(value.filter(currentId => currentId !== imageId));
  }, [ disabled, onChange, value ]);

  const handleClearAll = useCallback((): void =>
  {
    if (disabled === true)
    {
      return;
    }
    onChange([]);
  }, [ disabled, onChange ]);

  const overflowCount = Math.max(0, value.length - MAX_VISIBLE_MINI_THUMBS);
  const hasConstraintBadges = countRangeHint !== undefined || formatsLabel !== undefined;
  const constraintBadges = hasConstraintBadges === true
    ? <ImagePickerConstraintBadges constraints={constraints} size="xs" isInline={true}/>
    : undefined;

  const labelNode: ReactNode = label !== undefined ? (
    constraintBadges !== undefined ? (
      <Group gap="xs" align="center" display="inline-flex">
        <span>{label}</span>
        {constraintBadges}
      </Group>
    ) : label
  ) : undefined;

  return (
    <Input.Wrapper
      id={id}
      label={labelNode}
      description={description}
      error={error}
      required={required}
      mb="sm"
    >
      <Paper withBorder radius="sm" p="sm" mt={label !== undefined || description !== undefined ? 4 : 0}>
        {label === undefined && constraintBadges !== undefined && (
          <Box mb="xs">
            {constraintBadges}
          </Box>
        )}
        {value.length === 0 ? (
          <Group justify="space-between" align="center" gap="sm" wrap="wrap" mih={MINI_THUMB_HEIGHT}>
            <Group gap="xs" align="center">
              <ImageIcon size={Common.IconMediumSize} stroke={Common.IconStrokeSize} color="var(--mantine-color-dimmed)"/>
              <Text size="sm" c="dimmed">
                {isSingle === true
                  ? t("imagePicker.emptyFieldSingle")
                  : t("imagePicker.emptyFieldMultiple")}
              </Text>
            </Group>
            <Button
              size="xs"
              variant="default"
              disabled={disabled}
              leftSection={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
              onClick={openPicker}
            >
              {isSingle === true
                ? t("imagePicker.pickSingle")
                : t("imagePicker.pickMultiple")}
            </Button>
          </Group>
        ) : (
          <Group justify="space-between" align="center" gap="sm" wrap="wrap" mih={MINI_THUMB_HEIGHT}>
            <Group gap="xs" align="center" wrap="wrap">
              {visibleSummaries.map(summary => (
                <Tooltip key={summary.id} label={summary.name} openDelay={300}>
                  <Box className={style.miniThumbWrap}>
                    <ImageThumbnail
                      imageOrUrl={summary}
                      edge="100%"
                      requestEdge={MINI_THUMB_REQUEST_EDGE}
                      fit="cover"
                      radius={0}
                    />
                    {disabled === false && (
                      <ActionIcon
                        size={18}
                        radius="xl"
                        variant="filled"
                        color="dark"
                        className={style.miniThumbRemove}
                        onClick={() => handleRemoveImage(summary.id)}
                      >
                        <IconX size={11} stroke={2}/>
                      </ActionIcon>
                    )}
                  </Box>
                </Tooltip>
              ))}
              {isLoadingVisibleSummaries === true && visibleSummaries.length === 0 && value.length > 0 && (
                <Text size="sm" c="dimmed">
                  {t("imagePicker.selectedCount", { count: value.length })}
                </Text>
              )}
              {overflowCount > 0 && (
                <Badge variant="light" color="gray" size="md" radius="sm">
                  {t("imagePicker.overflowCount", { count: overflowCount })}
                </Badge>
              )}
            </Group>

            <Group gap="xs" align="center">
              <Button
                size="xs"
                variant="default"
                disabled={disabled}
                onClick={openPicker}
              >
                {t("imagePicker.change")}
              </Button>
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                disabled={disabled}
                onClick={handleClearAll}
              >
                {t("imagePicker.clear")}
              </Button>
            </Group>
          </Group>
        )}
      </Paper>
    </Input.Wrapper>
  );
}
