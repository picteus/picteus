import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { REPOSITORIES_MANUAL_URL } from "utils";
import { Common, EntityIcons, GettingStartedSlot } from "app/components";


const REPOSITORIES_ONBOARDING_VIDEO_URL = "https://youtu.be/_wuDYBDr3Zs";
const REPOSITORY_CARD_ICON_SIZE = 18;

type RepositoriesGettingStartedSlotPropsType = {
  readonly onChooseFolder: () => void;
};

export default function RepositoriesGettingStartedSlot({
  onChooseFolder
}: RepositoriesGettingStartedSlotPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const RepositoryIcon = EntityIcons.repository;

  return (
    <GettingStartedSlot
      videoUrl={REPOSITORIES_ONBOARDING_VIDEO_URL}
      videoTitle={t("repositoryScreen.firstLaunch.title")}
      manualUrl={REPOSITORIES_MANUAL_URL}
      cards={[
        {
          key: "choose-folder",
          icon: (
            <RepositoryIcon
              size={REPOSITORY_CARD_ICON_SIZE}
              stroke={Common.IconStrokeSize}
              color="var(--mantine-color-blue-filled)"
            />
          ),
          title: t("repositoryScreen.firstLaunch.title"),
          description: t("repositoryScreen.firstLaunch.description"),
          buttonText: t("repositoryScreen.firstLaunch.chooseFolder"),
          onAction: onChooseFolder
        }
      ]}
    />
  );
}
