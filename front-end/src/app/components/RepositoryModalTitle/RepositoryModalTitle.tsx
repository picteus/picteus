import { type ReactElement } from "react";
import { Stack, Title } from "@mantine/core";

import { type Repository } from "@picteus/ws-client";

import RepositoryIdentity from "../RepositoryIdentity/RepositoryIdentity.tsx";


type RepositoryModalTitlePropsType = {
  readonly repository: Repository;
  readonly title: string;
};

export default function RepositoryModalTitle({
  repository,
  title
}: RepositoryModalTitlePropsType): ReactElement
{
  return (
    <Stack gap="xs" w="100%" miw={0}>
      <Title order={3}>{title}</Title>
      <RepositoryIdentity repository={repository}/>
    </Stack>
  );
}
