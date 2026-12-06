import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Image } from "@picteus/ws-client";

import { ImageOrSummary, ViewMode, WithNavigationType } from "types";
import { ImageService } from "app/services";


type ImageVisualizerContextValue = {
  selectedImage: ImageOrSummary | undefined;
  images: ImageOrSummary[];
  viewMode: ViewMode;
};

export default function useImageNavigation(initialValue?: ImageVisualizerContextValue): WithNavigationType & {
  setImages: (images: ImageOrSummary[]) => void;
  containsImage: (imageId: string) => boolean;
  setSelectedImage: (selectedImage: ImageOrSummary) => void;
  selectedImage: ImageOrSummary | undefined;
  updateImage: (image: Image) => void;
  removeImage: (imageId: string) => number;
  removeImagesByRepositoryId: (repositoryId: string) => number;
}
{
  const [ state, setState ] = useState<ImageVisualizerContextValue>(initialValue ?? {
    selectedImage: undefined,
    images: [],
    viewMode: "masonry"
  });
  const stateRef = useRef<ImageVisualizerContextValue>(state);
  const targetImageIdRef = useRef<string | undefined>(initialValue?.selectedImage?.id);
  const navigationRequestIdRef = useRef<number>(0);

  const syncNavigationTarget = useCallback((nextTargetImageId: string | undefined): number =>
  {
    targetImageIdRef.current = nextTargetImageId;
    navigationRequestIdRef.current += 1;
    return navigationRequestIdRef.current;
  }, []);

  useEffect(() =>
  {
    stateRef.current = state;
  }, [ state ]);

  useEffect(() =>
  {
    return (): void =>
    {
      syncNavigationTarget(undefined);
    };
  }, [ syncNavigationTarget ]);

  const setImages = useCallback((images: ImageOrSummary[]): void =>
  {
    setState(previousState => ({ ...previousState, images }));
  }, []);

  const containsImage = useCallback((imageId: string): boolean =>
  {
    return stateRef.current.images.find(image => image.id === imageId) !== undefined || stateRef.current.selectedImage?.id === imageId;
  }, []);

  const setSelectedImage = useCallback((selectedImage: ImageOrSummary): void =>
  {
    syncNavigationTarget(selectedImage.id);
    setState(previousState => ({ ...previousState, selectedImage }));
  }, [ syncNavigationTarget ]);

  const updateImage = useCallback((image: Image): void =>
  {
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

  const removeImage = useCallback((imageId: string): number =>
  {
    const initialIndex = stateRef.current.images.findIndex(anImage => anImage.id === imageId);
    const newLength = initialIndex !== -1 ? stateRef.current.images.length - 1 : stateRef.current.images.length;

    setState(previousState =>
    {
      const images = [ ...previousState.images ];
      const index = images.findIndex(anImage => anImage.id === imageId);
      if (index !== -1)
      {
        images.splice(index, 1);
      }
      const selectedImage = previousState.selectedImage?.id === imageId ? (index >= 1 ? images[index - 1] : (images.length === 0 ? undefined : images[index])) : previousState.selectedImage;
      syncNavigationTarget(selectedImage?.id);
      return { ...previousState, images, selectedImage };
    });

    return newLength;
  }, [ syncNavigationTarget ]);

  const removeImagesByRepositoryId = useCallback((repositoryId: string): number =>
  {
    const remainingImages = stateRef.current.images.filter(anImage => anImage.repositoryId !== repositoryId);
    const newLength = remainingImages.length;

    setState(previousState =>
    {
      const previousImages = previousState.images;
      const selectedIndex = previousImages.findIndex(anImage => anImage.id === previousState.selectedImage?.id);
      const images = previousImages.filter(anImage => anImage.repositoryId !== repositoryId);
      let selectedImage = previousState.selectedImage;

      if (selectedImage?.repositoryId === repositoryId)
      {
        if (images.length === 0)
        {
          selectedImage = undefined;
        }
        else
        {
          const nextCandidate = previousImages.slice(selectedIndex + 1).find(anImage => anImage.repositoryId !== repositoryId);
          const previousCandidate = selectedIndex > 0
            ? previousImages.slice(0, selectedIndex).reverse().find(anImage => anImage.repositoryId !== repositoryId)
            : undefined;
          selectedImage = nextCandidate ?? previousCandidate ?? images[0];
        }
      }

      syncNavigationTarget(selectedImage?.id);
      return { ...previousState, images, selectedImage };
    });

    return newLength;
  }, [ syncNavigationTarget ]);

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
    const requestId = syncNavigationTarget(targetImage.id);

    // We make a call to make sure that the data is up to date
    ImageService.get({ id: targetImage.id }).then(fetchedImage =>
    {
      if (navigationRequestIdRef.current !== requestId)
      {
        return;
      }
      setState(previousValue => ({ ...previousValue, selectedImage: fetchedImage }));
    }).catch(() =>
    {
      if (navigationRequestIdRef.current === requestId)
      {
        targetImageIdRef.current = stateRef.current.selectedImage?.id;
      }
    });
  }, [ syncNavigationTarget ]);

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
    removeImage,
    removeImagesByRepositoryId,
    hasPrevious,
    hasNext,
    onPrevious,
    onNext
  ]);
}
