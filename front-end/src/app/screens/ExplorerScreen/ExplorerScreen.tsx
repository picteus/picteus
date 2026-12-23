import { ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { IconPhotoSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { RepositoryMode } from "@picteus/ws-client";

import { ExplorerNavigationStateType, ViewTabDataType } from "types";
import { ROUTES } from "utils";
import { TitleBarPortal } from "app/layout";
import { useRepositories } from "app/hooks";
import { FiltersService, RepositoriesService, StorageService } from "app/services";
import { EmptyResults, ImagesView, StackableScreen } from "app/components";


function resolveNavigationViewData(
  baseViewData: ViewTabDataType,
  navigationState: ExplorerNavigationStateType | null
): ViewTabDataType | undefined
{
  if (navigationState === null)
  {
    return undefined;
  }
  const latestMode = StorageService.getMainViewTabData(FiltersService.defaultFilter).mode ?? baseViewData.mode;
  if (navigationState.openCollectionId !== undefined)
  {
    return {
      mode: latestMode,
      filterOrCollectionId: { collectionId: navigationState.openCollectionId }
    };
  }
  if (navigationState.openRepositoryId !== undefined)
  {
    return {
      mode: latestMode,
      filterOrCollectionId: {
        filter: {
          ...FiltersService.defaultFilter,
          ...RepositoriesService.createSearchFilter(navigationState.openRepositoryId)
        }
      }
    };
  }
  if (navigationState.shouldResetFilter === true)
  {
    return {
      mode: latestMode,
      filterOrCollectionId: { filter: FiltersService.defaultFilter }
    };
  }
  return undefined;
}

export default function ExplorerScreen(): ReactElement
{
  const [ t ] = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: repositories = [] } = useRepositories();
  const handledNavigationTimestampRef = useRef<number | undefined>(undefined);

  const [ viewData, setViewData ] = useState<ViewTabDataType>(() =>
  {
    const storedViewData = StorageService.getMainViewTabData(FiltersService.defaultFilter);
    const navigationState = location.state as ExplorerNavigationStateType | null;
    const overriddenViewData = resolveNavigationViewData(storedViewData, navigationState);
    if (overriddenViewData !== undefined && navigationState !== null)
    {
      handledNavigationTimestampRef.current = navigationState.requestTimestamp;
      StorageService.setMainViewTabData(overriddenViewData);
      return overriddenViewData;
    }
    return storedViewData;
  });

  useEffect(() =>
  {
    const navigationState = location.state as ExplorerNavigationStateType | null;
    if (navigationState === null)
    {
      return;
    }

    const isActionable = navigationState.openCollectionId !== undefined
      || navigationState.openRepositoryId !== undefined
      || navigationState.shouldResetFilter === true;
    if (isActionable === false)
    {
      return;
    }

    const requestTimestamp = navigationState.requestTimestamp;
    if (handledNavigationTimestampRef.current !== requestTimestamp)
    {
      handledNavigationTimestampRef.current = requestTimestamp;
      setViewData(previous =>
      {
        const nextViewData = resolveNavigationViewData(previous, navigationState);
        if (nextViewData === undefined)
        {
          return previous;
        }
        StorageService.setMainViewTabData(nextViewData);
        return nextViewData;
      });
    }

    navigate(location.pathname, { replace: true, state: null });
  }, [ location.pathname, location.state, navigate ]);

  const computeEmptyResults = useCallback(() =>
  {
    const repositoriesExists = repositories.length > 0;
    const areAllRepositoriesDisabled = repositoriesExists && repositories.every((repository) => repository.mode === RepositoryMode.Disabled);

    if (areAllRepositoriesDisabled)
    {
      return (
        <EmptyResults
          icon={IconPhotoSearch}
          title={t("emptyImages.titleAllRepositoriesDisabled")}
          description={t("emptyImages.descriptionAllRepositoriesDisabled")}
          buttonText={t("emptyImages.buttonTextNoRepository")}
          buttonAction={() => navigate(ROUTES.repositories)}
        />
      );
    }

    return (
      <EmptyResults
        icon={IconPhotoSearch}
        description={t(repositoriesExists ? "emptyImages.description" : "emptyImages.descriptionNoRepository")}
        title={t("emptyImages.title")}
        buttonText={t("emptyImages.buttonTextNoRepository")}
        buttonAction={repositoriesExists ? undefined : () => navigate(ROUTES.repositories)}
      />
    );
  }, [ navigate, repositories, t ]);

  return (
    <StackableScreen screen="explorer">
      <TitleBarPortal>
        {null}
      </TitleBarPortal>
      <ImagesView
        viewData={viewData}
        isDefault={true}
        onEmptyResults={computeEmptyResults}
      />
    </StackableScreen>
  );
}
