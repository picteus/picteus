import React, { ReactElement } from "react";
import { Badge } from "@mantine/core";
import { useTranslation } from "react-i18next";


export default function NotOnThisImageBadge(): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Badge
      size="xs"
      variant="light"
      color="gray"
      radius="sm"
      tt="none"
      fw={400}
      flex="0 0 auto"
    >
      {t("imageDetail.settings.notOnThisImage")}
    </Badge>
  );
}
