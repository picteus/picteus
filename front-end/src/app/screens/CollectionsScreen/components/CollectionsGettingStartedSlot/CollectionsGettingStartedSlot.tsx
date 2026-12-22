import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { COLLECTIONS_MANUAL_URL } from "utils";
import { CollectionIcon, GettingStartedSlot } from "app/components";


const COLLECTIONS_ONBOARDING_VIDEO_URL = "https://www.youtube.com/watch?v=Qr1qGJdnSKM&list=PLT5K7_a_yBtw";
const COLLECTION_CARD_ICON_SIZE = 18;

type CollectionsGettingStartedSlotPropsType = {
  readonly onNewSmartCollection: () => void;
  readonly onNewManualCollection: () => void;
};

export default function CollectionsGettingStartedSlot({
  onNewSmartCollection,
  onNewManualCollection
}: CollectionsGettingStartedSlotPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <GettingStartedSlot
      videoUrl={COLLECTIONS_ONBOARDING_VIDEO_URL}
      videoTitle={t("collectionsScreen.emptyState.videoTitle")}
      manualUrl={COLLECTIONS_MANUAL_URL}
      cards={[
        {
          key: "smart",
          icon: (
            <CollectionIcon
              kind="smart"
              size={COLLECTION_CARD_ICON_SIZE}
              color="var(--mantine-color-blue-filled)"
            />
          ),
          title: t("collectionsScreen.kind.smartFull"),
          description: t("collectionsScreen.emptyState.smartCardDescription"),
          buttonText: t("collectionsScreen.emptyState.smartCardButton"),
          onAction: onNewSmartCollection
        },
        {
          key: "manual",
          icon: (
            <CollectionIcon
              kind="manual"
              size={COLLECTION_CARD_ICON_SIZE}
              color="var(--mantine-color-blue-filled)"
            />
          ),
          title: t("collectionsScreen.kind.manualFull"),
          description: t("collectionsScreen.emptyState.manualCardDescription"),
          buttonText: t("collectionsScreen.emptyState.manualCardButton"),
          onAction: onNewManualCollection
        }
      ]}
    />
  );
}
