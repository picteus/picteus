import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { Image } from "@picteus/ws-client";

import { ImageOrSummary, ViewMode, WithNavigationType } from "types";
import { ApiCallError } from "utils";
import { ImageService } from "app/services";
import { queryKeys } from "app/query";


type ImageVisualizerStateType = {
  selectedImage: ImageOrSummary | undefined;
  images: ImageOrSummary[];
  viewMode: ViewMode;
};

type ImageVisualizerInitialValueType = ImageVisualizerStateType & {
  initialTargetImageId?: string;
};

type FetchImageOptionsType = {
  readonly onError?: (error: ApiCallError) => void;
};

export default function useImageNavigation(initialValue?: ImageVisualizerInitialValueType): WithNavigationType & {
  setImages: (images: ImageOrSummary[]) => void;
  containsImage: (imageId: string) => boolean;
  setSelectedImage: (selectedImage: ImageOrSummary) => void;
  selectedImage: ImageOrSummary | undefined;
  updateImage: (image: Image) => void;
  loadSelectedImage: (imageId: string, options?: FetchImageOptionsType) => void;
  refreshImage: (imageId: string, options?: FetchImageOptionsType) => void;
  removeImage: (imageId: string) => number;
  removeImagesByRepositoryId: (repositoryId: string, onHydrateError?: (error: ApiCallError) => void) => number;
}
{
  const queryClient = useQueryClient();
  const [ state, setState ] = useState<ImageVisualizerStateType>(() => ({
    selectedImage: initialValue?.selectedImage,
    images: initialValue?.images ?? [],
    viewMode: initialValue?.viewMode ?? "masonry"
  }));
  const stateRef = useRef<ImageVisualizerStateType>(state);
  const targetImageIdRef = useRef<string | undefined>(initialValue?.selectedImage?.id ?? initialValue?.initialTargetImageId);
  const requestSequenceRef = useRef<number>(0);
  // Tracks the latest in-flight request sequence per image so out-of-order HTTP responses cannot overwrite newer updates
  const latestRequestIdByImageIdRef = useRef<Map<string, number>>(new Map<string, number>());
  const isMountedRef = useRef<boolean>(true);

  useLayoutEffect(() =>
  {
    stateRef.current = state;
  }, [ state ]);

  useEffect(() =>
  {
    isMountedRef.current = true;
    return (): void =>
    {
      isMountedRef.current = false;
      requestSequenceRef.current += 1;
      latestRequestIdByImageIdRef.current.clear();
    };
  }, []);

  const beginImageFetch = useCallback((imageId: string): number =>
  {
    requestSequenceRef.current += 1;
    const requestId = requestSequenceRef.current;
    latestRequestIdByImageIdRef.current.set(imageId, requestId);
    return requestId;
  }, []);

  const isLatestImageFetch = useCallback((imageId: string, requestId: number): boolean =>
  {
    return isMountedRef.current === true && latestRequestIdByImageIdRef.current.get(imageId) === requestId;
  }, []);

  const applyFetchedImage = useCallback((fetchedImage: Image, requestId: number): void =>
  {
    if (isLatestImageFetch(fetchedImage.id, requestId) === false)
    {
      return;
    }

    queryClient.setQueryData(queryKeys.images.detail(fetchedImage.id), fetchedImage);

    setState(previousState =>
    {
      const images = [ ...previousState.images ];
      const index = images.findIndex(anImage => anImage.id === fetchedImage.id);
      if (index !== -1)
      {
        images.splice(index, 1, fetchedImage);
      }
      const shouldUpdateSelected = targetImageIdRef.current === fetchedImage.id
        || (targetImageIdRef.current === undefined && previousState.selectedImage?.id === fetchedImage.id);
      const selectedImage = shouldUpdateSelected === true ? fetchedImage : previousState.selectedImage;
      return { ...previousState, images, selectedImage };
    });
  }, [ isLatestImageFetch, queryClient ]);

  const setImages = useCallback((images: ImageOrSummary[]): void =>
  {
    setState(previousState => ({ ...previousState, images }));
  }, []);

  const containsImage = useCallback((imageId: string): boolean =>
  {
    return targetImageIdRef.current === imageId
      || stateRef.current.selectedImage?.id === imageId
      || stateRef.current.images.some(image => image.id === imageId);
  }, []);

  const setSelectedImage = useCallback((selectedImage: ImageOrSummary): void =>
  {
    targetImageIdRef.current = selectedImage.id;
    latestRequestIdByImageIdRef.current.delete(selectedImage.id);
    setState(previousState => ({ ...previousState, selectedImage }));
  }, []);

  const updateImage = useCallback((image: Image): void =>
  {
    latestRequestIdByImageIdRef.current.delete(image.id);
    setState(previousState =>
    {
      const images = [ ...previousState.images ];
      const index = images.findIndex(anImage => anImage.id === image.id);
      if (index !== -1)
      {
        images.splice(index, 1, image);
      }
      const selectedImage = previousState.selectedImage?.id === image.id ? image : previousState.selectedImage;
      return { ...previousState, images, selectedImage };
    });
  }, []);

  const refreshImage = useCallback((imageId: string, options?: FetchImageOptionsType): void =>
  {
    const requestId = beginImageFetch(imageId);

    ImageService.get({ id: imageId }).then(fetchedImage =>
    {
      applyFetchedImage(fetchedImage, requestId);
    }).catch((error: ApiCallError) =>
    {
      if (isLatestImageFetch(imageId, requestId) === true)
      {
        options?.onError?.(error);
      }
    });
  }, [ applyFetchedImage, beginImageFetch, isLatestImageFetch ]);

  const loadSelectedImage = useCallback((imageId: string, options?: FetchImageOptionsType): void =>
  {
    targetImageIdRef.current = imageId;
    const requestId = beginImageFetch(imageId);

    ImageService.get({ id: imageId }).then(fetchedImage =>
    {
      applyFetchedImage(fetchedImage, requestId);
    }).catch((error: ApiCallError) =>
    {
      if (isLatestImageFetch(imageId, requestId) === true)
      {
        if (targetImageIdRef.current === imageId)
        {
          targetImageIdRef.current = stateRef.current.selectedImage?.id;
        }
        options?.onError?.(error);
      }
    });
  }, [ applyFetchedImage, beginImageFetch, isLatestImageFetch ]);

  const removeImage = useCallback((imageId: string): number =>
  {
    latestRequestIdByImageIdRef.current.delete(imageId);
    const previousImages = stateRef.current.images;
    const removedIndex = previousImages.findIndex(anImage => anImage.id === imageId);
    const remainingImages = removedIndex !== -1
      ? [ ...previousImages.slice(0, removedIndex), ...previousImages.slice(removedIndex + 1) ]
      : previousImages;

    const currentSelectedId = targetImageIdRef.current ?? stateRef.current.selectedImage?.id;
    let nextSelectedImage: ImageOrSummary | undefined = stateRef.current.selectedImage;
    let imageIdToHydrate: string | undefined = undefined;

    if (currentSelectedId === imageId)
    {
      const fallbackImage = remainingImages.length === 0
        ? undefined
        : (removedIndex >= 1 ? remainingImages[removedIndex - 1] : remainingImages[Math.max(0, removedIndex)]);
      targetImageIdRef.current = fallbackImage?.id;
      if (fallbackImage !== undefined && !("metadata" in fallbackImage))
      {
        nextSelectedImage = undefined;
        imageIdToHydrate = fallbackImage.id;
      }
      else
      {
        nextSelectedImage = fallbackImage;
      }
    }

    setState(previousState =>
    {
      const images = previousState.images.filter(anImage => anImage.id !== imageId);
      const selectedImage = previousState.selectedImage?.id === imageId
        ? nextSelectedImage
        : previousState.selectedImage;
      return { ...previousState, images, selectedImage };
    });

    if (imageIdToHydrate !== undefined)
    {
      loadSelectedImage(imageIdToHydrate);
    }

    return remainingImages.length;
  }, [ loadSelectedImage ]);

  const removeImagesByRepositoryId = useCallback((
    repositoryId: string,
    onHydrateError?: (error: ApiCallError) => void
  ): number =>
  {
    const previousImages = stateRef.current.images;
    for (const anImage of previousImages)
    {
      if (anImage.repositoryId === repositoryId)
      {
        latestRequestIdByImageIdRef.current.delete(anImage.id);
      }
    }
    const remainingImages = previousImages.filter(anImage => anImage.repositoryId !== repositoryId);

    const currentSelectedImage = stateRef.current.selectedImage;
    const currentSelectedId = targetImageIdRef.current ?? currentSelectedImage?.id;
    const currentSelectedEntry = previousImages.find(anImage => anImage.id === currentSelectedId) ?? currentSelectedImage;
    let nextSelectedImage: ImageOrSummary | undefined = currentSelectedImage;
    let imageIdToHydrate: string | undefined = undefined;

    if (currentSelectedEntry?.repositoryId === repositoryId)
    {
      if (currentSelectedId !== undefined)
      {
        latestRequestIdByImageIdRef.current.delete(currentSelectedId);
      }
      if (remainingImages.length === 0)
      {
        targetImageIdRef.current = undefined;
        nextSelectedImage = undefined;
      }
      else
      {
        const selectedIndex = previousImages.findIndex(anImage => anImage.id === currentSelectedId);
        const nextCandidate = selectedIndex !== -1
          ? previousImages.slice(selectedIndex + 1).find(anImage => anImage.repositoryId !== repositoryId)
          : undefined;
        const previousCandidate = selectedIndex > 0
          ? previousImages.slice(0, selectedIndex).reverse().find(anImage => anImage.repositoryId !== repositoryId)
          : undefined;
        const fallbackImage = nextCandidate ?? previousCandidate ?? remainingImages[0];
        targetImageIdRef.current = fallbackImage.id;
        if (!("metadata" in fallbackImage))
        {
          nextSelectedImage = undefined;
          imageIdToHydrate = fallbackImage.id;
        }
        else
        {
          nextSelectedImage = fallbackImage;
        }
      }
    }

    setState(previousState =>
    {
      const images = previousState.images.filter(anImage => anImage.repositoryId !== repositoryId);
      const selectedImage = previousState.selectedImage?.repositoryId === repositoryId
        ? nextSelectedImage
        : previousState.selectedImage;
      return { ...previousState, images, selectedImage };
    });

    if (imageIdToHydrate !== undefined)
    {
      loadSelectedImage(imageIdToHydrate, { onError: onHydrateError });
    }

    return remainingImages.length;
  }, [ loadSelectedImage ]);

  const computeHas = useCallback((direction: "previous" | "next"): boolean =>
  {
    const previousAndNextImages = state.images;
    if (previousAndNextImages.length <= 1)
    {
      return false;
    }
    const index = previousAndNextImages.findIndex(image => image.id === state.selectedImage?.id);
    if (index === -1)
    {
      return false;
    }
    if (direction === "previous")
    {
      return index > 0;
    }
    return index < previousAndNextImages.length - 1;
  }, [ state ]);

  const hasPrevious = useMemo<boolean>(() => computeHas("previous"), [ computeHas ]);

  const hasNext = useMemo<boolean>(() => computeHas("next"), [ computeHas ]);

  const handleOnNavigate = useCallback((direction: number): void =>
  {
    const previousAndNextImages = stateRef.current.images;
    const currentImageId = targetImageIdRef.current ?? stateRef.current.selectedImage?.id;
    if (currentImageId === undefined)
    {
      return;
    }

    const index = previousAndNextImages.findIndex(image => image.id === currentImageId);
    if (index === -1)
    {
      return;
    }

    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= previousAndNextImages.length)
    {
      return;
    }

    const targetImage = previousAndNextImages[newIndex];
    // We make a call to make sure that the data is up to date
    loadSelectedImage(targetImage.id);
  }, [ loadSelectedImage ]);

  const onPrevious = useCallback((): void =>
  {
    handleOnNavigate(-1);
  }, [ handleOnNavigate ]);

  const onNext = useCallback((): void =>
  {
    handleOnNavigate(1);
  }, [ handleOnNavigate ]);

  return useMemo(() => ({
    setImages,
    containsImage,
    setSelectedImage,
    selectedImage: state.selectedImage,
    updateImage,
    loadSelectedImage,
    refreshImage,
    removeImage,
    removeImagesByRepositoryId,
    hasPrevious,
    hasNext,
    onPrevious,
    onNext
  }), [
    setImages,
    containsImage,
    setSelectedImage,
    state.selectedImage,
    updateImage,
    loadSelectedImage,
    refreshImage,
    removeImage,
    removeImagesByRepositoryId,
    hasPrevious,
    hasNext,
    onPrevious,
    onNext
  ]);
}
