import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { GenerationJob, GenerationJobSearchResult, Image, ImageFeatureType } from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { GenerationService } from "app/services";
import { queryKeys } from "app/query";


const JOB_ID_FEATURE_NAME = "jobId";

function hasImageFeatures(image: ImageOrSummary): image is Image
{
  return "features" in image && Array.isArray((image as Image).features) === true;
}

function extractJobIdFromFeatures(image: Image): string | undefined
{
  const matchingFeature = image.features.find(feature =>
    feature.type === ImageFeatureType.Identity
    && feature.name === JOB_ID_FEATURE_NAME
    && typeof feature.value === "string"
    && feature.value.trim().length > 0
  );
  return typeof matchingFeature?.value === "string" ? matchingFeature.value.trim() : undefined;
}

export type UseImageOriginatingGenerationJobResultType =
  {
    readonly job?: GenerationJob;
    readonly isLoading: boolean;
  };

export default function useImageOriginatingGenerationJob(
  image: ImageOrSummary
): UseImageOriginatingGenerationJobResultType
{
  const isFullImage = hasImageFeatures(image);
  const featureJobId = useMemo<string | undefined>(
    () => (isFullImage === true ? extractJobIdFromFeatures(image) : undefined),
    [ isFullImage, image ]
  );

  const shouldQueryByJobId = isFullImage === true && featureJobId !== undefined;
  const shouldQueryByOutputAssetId = isFullImage === false && image.id.length > 0;

  const jobByIdQuery = useQuery<GenerationJob, Error>(
    {
      queryKey: queryKeys.generations.detail(featureJobId ?? ""),
      queryFn: (): Promise<GenerationJob> => GenerationService.get(featureJobId!),
      enabled: shouldQueryByJobId,
      retry: false
    }
  );

  const searchParameters = useMemo(
    () => ({ filter: { outputAssetId: image.id }, range: { take: 1 } }),
    [ image.id ]
  );
  const searchFilterKey = useMemo(
    () => JSON.stringify(searchParameters),
    [ searchParameters ]
  );

  const jobByOutputAssetQuery = useQuery<GenerationJobSearchResult, Error>(
    {
      queryKey: queryKeys.generations.search(searchFilterKey),
      queryFn: (): Promise<GenerationJobSearchResult> => GenerationService.search(searchParameters),
      enabled: shouldQueryByOutputAssetId,
      retry: false
    }
  );

  if (shouldQueryByJobId === true)
  {
    return {
      job: jobByIdQuery.isError === true ? undefined : jobByIdQuery.data,
      isLoading: jobByIdQuery.isLoading
    };
  }

  if (shouldQueryByOutputAssetId === true)
  {
    return {
      job: jobByOutputAssetQuery.isError === true ? undefined : jobByOutputAssetQuery.data?.items[0],
      isLoading: jobByOutputAssetQuery.isLoading
    };
  }

  return {
    job: undefined,
    isLoading: false
  };
}
