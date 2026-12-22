import { type ReactElement, type ReactNode, useState } from "react";
import { Anchor, Button, Flex, Group, Paper, Stack, Text } from "@mantine/core";
import { IconBook, IconExternalLink } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { APPLICATION_MANUAL_URL } from "utils";
import { useOpenBrowser } from "app/hooks";

import Common from "../Common/Common.ts";
import IconTile from "../IconTile/IconTile.tsx";


const VIDEO_WIDTH = 400;
const VIDEO_HEIGHT = 225;
const CARD_ICON_TILE_EDGE = 34;

type GettingStartedActionCardType = {
  readonly key: string;
  readonly icon: ReactNode;
  readonly title: string;
  readonly description: string;
  readonly buttonText: string;
  readonly onAction: () => void;
};

type GettingStartedSlotPropsType = {
  readonly videoUrl: string;
  readonly videoTitle: string;
  readonly cards: readonly GettingStartedActionCardType[];
  readonly manualUrl?: string;
};

function computeYouTubeEmbedUrl(videoUrl: string): string
{
  try
  {
    const parsedUrl = new URL(videoUrl);
    const watchVideoId = parsedUrl.searchParams.get("v");
    if (watchVideoId !== null && watchVideoId.length > 0)
    {
      return `https://www.youtube.com/embed/${watchVideoId}`;
    }
    const pathVideoId = parsedUrl.pathname.split("/").filter(segment => segment !== "").pop() ?? "";
    return `https://www.youtube.com/embed/${pathVideoId}`;
  }
  catch
  {
    const withoutQuery = videoUrl.split("?")[0];
    const videoId = withoutQuery.split("/").filter(segment => segment !== "").pop() ?? "";
    return `https://www.youtube.com/embed/${videoId}`;
  }
}

export default function GettingStartedSlot({
  videoUrl,
  videoTitle,
  cards,
  manualUrl = APPLICATION_MANUAL_URL
}: GettingStartedSlotPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const openBrowser = useOpenBrowser();
  const [ hasVideoError, setHasVideoError ] = useState<boolean>(false);

  function renderVideo(): ReactElement
  {
    if (hasVideoError === true)
    {
      return (
        <Flex
          w={VIDEO_WIDTH}
          h={VIDEO_HEIGHT}
          direction="column"
          align="center"
          justify="center"
          gap="md"
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
          flex="0 0 auto"
          bdrs="sm"
        >
          <Button variant="default" onClick={() => void openBrowser(videoUrl)}>
            {t("firstLaunch.watchOnYoutube")}
          </Button>
        </Flex>
      );
    }

    return (
      <iframe
        style={{
          width: VIDEO_WIDTH,
          height: VIDEO_HEIGHT,
          border: 0,
          borderRadius: "var(--mantine-radius-sm)",
          background: "var(--mantine-color-black)",
          flex: "0 0 auto"
        }}
        src={computeYouTubeEmbedUrl(videoUrl)}
        title={videoTitle}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        onError={() => setHasVideoError(true)}
      />
    );
  }

  return (
    <Paper withBorder radius="md" p="lg">
      <Flex gap="lg" align="flex-start" wrap="wrap">
        {renderVideo()}
        <Stack gap="sm" flex={1} miw={280}>
          <Text size="xs" fw={700} tt="uppercase" c="blue" lts="0.05em">
            {t("firstLaunch.caption")}
          </Text>
          <Stack gap="sm" maw={520} w="100%">
            {cards.map(card => (
              <Paper key={card.key} withBorder radius="md" p="lg">
                <Stack gap="sm">
                  <Group gap="sm" align="center">
                    <IconTile
                      size={CARD_ICON_TILE_EDGE}
                      isBordered={false}
                      bg="light-dark(var(--mantine-color-blue-0), var(--mantine-color-blue-light))"
                    >
                      {card.icon}
                    </IconTile>
                    <Text size="md" fw={600}>
                      {card.title}
                    </Text>
                  </Group>
                  <Text size="sm" c="dimmed" lh={1.5}>
                    {card.description}
                  </Text>
                  <Group mt={4}>
                    <Button variant="default" onClick={card.onAction}>
                      {card.buttonText}
                    </Button>
                  </Group>
                </Stack>
              </Paper>
            ))}
            <Anchor
              component="button"
              type="button"
              size="sm"
              fw={500}
              w="fit-content"
              onClick={() => void openBrowser(manualUrl)}
            >
              <Group gap={6} align="center" wrap="nowrap">
                <IconBook size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                <Text component="span" size="sm" fw={500}>
                  {t("firstLaunch.readManual")}
                </Text>
                <IconExternalLink size={13} stroke={Common.IconStrokeSize}/>
              </Group>
            </Anchor>
          </Stack>
        </Stack>
      </Flex>
    </Paper>
  );
}
