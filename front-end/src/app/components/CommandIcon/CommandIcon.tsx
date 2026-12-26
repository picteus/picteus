import { type ReactElement } from "react";

import { ManifestExtensionCommand } from "@picteus/ws-client";

import { IconSizeType, UiCommandType } from "types";
import { ExtensionsService } from "app/services";
import PlatedIcon from "../ExtensionIcon/PlatedIcon.tsx";


type CommandIconPropsType = {
  readonly extensionId: string;
  readonly command: UiCommandType | ManifestExtensionCommand;
  readonly size: IconSizeType;
  readonly label?: string;
  readonly isInstalled?: boolean;
};

function resolveCommandLabel(
  command: UiCommandType | ManifestExtensionCommand,
  explicitLabel: string | undefined
): string
{
  if (explicitLabel !== undefined && explicitLabel.trim().length > 0)
  {
    return explicitLabel.trim();
  }
  if ("label" in command && command.label !== undefined && command.label.trim().length > 0)
  {
    return command.label.trim();
  }
  if ("specifications" in command)
  {
    const specificationLabel = command.specifications[0]?.label?.trim();
    if (specificationLabel !== undefined && specificationLabel.length > 0)
    {
      return specificationLabel;
    }
  }
  return command.id;
}

export default function CommandIcon({
  extensionId,
  command,
  size,
  label,
  isInstalled = true
}: CommandIconPropsType): ReactElement
{
  const iconUri = "on" in command ? command.ui?.iconUri : command.iconUri;
  const imageSrc = isInstalled === true && iconUri !== undefined && iconUri.trim().length > 0
    ? ExtensionsService.getCommandIconURL(extensionId, iconUri)
    : undefined;
  const commandLabel = resolveCommandLabel(command, label);

  return (
    <PlatedIcon
      imageSrc={imageSrc}
      size={size}
      fallbackLabel={commandLabel}
      fallbackColorKey={extensionId}
    />
  );
}
