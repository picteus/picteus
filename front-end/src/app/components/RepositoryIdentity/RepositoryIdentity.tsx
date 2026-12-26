import { type ReactElement, type ReactNode } from "react";
import { Box, Flex, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Repository } from "@picteus/ws-client";

import { shortenPath } from "utils";
import { useExtensionDisplayName } from "app/hooks";
import { RepositoriesService } from "app/services";

import Common from "../Common/Common.ts";
import ExtensionIcon from "../ExtensionIcon/ExtensionIcon.tsx";
import IconTile from "../IconTile/IconTile.tsx";
import RepositoryIcon from "../RepositoryIcon/RepositoryIcon.tsx";


type RepositoryIdentityBaseType = {
  readonly footer?: ReactNode;
  readonly subtitle?: string;
  readonly description?: string;
  readonly size?: "sm" | "md";
};

type RepositoryIdentityPropsType =
  RepositoryIdentityBaseType &
  (
    | {
      readonly repository: Repository;
      readonly name?: never;
      readonly url?: never;
    }
    | {
      readonly repository?: never;
      readonly name: string;
      readonly url: string;
    }
  );

export default function RepositoryIdentity({
  repository,
  name,
  url,
  footer,
  subtitle,
  description,
  size = "md"
}: RepositoryIdentityPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const extensionDisplayName = useExtensionDisplayName(repository?.extensionId);

  const isFromExtension = repository !== undefined && RepositoriesService.isFromExtension(repository) === true;
  const displayName = repository !== undefined ? repository.name : (name ?? "");
  const displayUrl = repository !== undefined ? repository.url : (url ?? "");
  const source = subtitle ?? (isFromExtension === true && repository?.extensionId !== undefined
    ? t("repositoryScreen.addedBy", { name: extensionDisplayName ?? repository.extensionId })
    : shortenPath(displayUrl));
  const isCompact = size === "sm";
  const plateSize = isCompact === true ? "md" : "lg";
  const tileSize = isCompact === true ? Common.IconMediumSize : Common.IconLargeSize;

  return (
    <Flex
      gap={isCompact === true ? "xs" : "sm"}
      align="center"
      wrap="nowrap"
      miw={0}
      flex={footer !== undefined ? 1 : "0 1 auto"}
    >
      {isFromExtension === true && repository?.extensionId !== undefined ? (
        <ExtensionIcon idOrExtension={repository.extensionId} size={plateSize}/>
      ) : (
        <IconTile
          size={tileSize}
          isBordered={false}
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
        >
          <RepositoryIcon repository={repository} size={isCompact === true ? "xs" : "sm"}/>
        </IconTile>
      )}
      <Box flex={1} miw={0}>
        <Text size="sm" fw={500} truncate>{displayName}</Text>
        <Text size="xs" c="dimmed" truncate>{source}</Text>
        {description !== undefined && description !== "" && (
          <Text size="xs" c="dimmed" truncate>{description}</Text>
        )}
      </Box>
      {footer}
    </Flex>
  );
}
