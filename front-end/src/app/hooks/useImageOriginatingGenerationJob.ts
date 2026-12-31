import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  ApplicationMetadata,
  GenerationJob,
  GenerationJobSearchResult,
  Image,
  ImageFeatureType
} from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { type GenerationInitialConfigurationType, GenerationService, ImageService } from "app/services";
import { queryKeys } from "app/query";

import { useAiModels } from "./queries";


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
    readonly initialConfiguration?: GenerationInitialConfigurationType;
    readonly isLoading: boolean;
  };

export default function useImageOriginatingGenerationJob(
  image: ImageOrSummary
): UseImageOriginatingGenerationJobResultType
{
  const { data: aiModels = [] } = useAiModels();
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

  const activeLocalJobQuery = shouldQueryByJobId === true
    ? jobByIdQuery
    : shouldQueryByOutputAssetId === true
      ? jobByOutputAssetQuery
      : undefined;

  const localJob: GenerationJob | undefined = shouldQueryByJobId === true
    ? (jobByIdQuery.isError === true ? undefined : jobByIdQuery.data)
    : shouldQueryByOutputAssetId === true
      ? (jobByOutputAssetQuery.isError === true ? undefined : jobByOutputAssetQuery.data?.items[0])
      : undefined;

  const isLocalJobLoading: boolean = activeLocalJobQuery?.isLoading === true;
  const isLocalJobSettled: boolean = activeLocalJobQuery === undefined || activeLocalJobQuery.status !== "pending";

  const shouldQueryApplicationMetadata: boolean =
    image.id.length > 0
    && isLocalJobSettled === true
    && localJob === undefined
    && ImageService.isApplicationMetadataSupported(image.format) === true;

  const applicationMetadataQuery = useQuery<ApplicationMetadata, Error>(
    {
      queryKey: queryKeys.images.applicationMetadata(image.id),
      queryFn: (): Promise<ApplicationMetadata> => ImageService.getApplicationMetadata(image.id),
      enabled: shouldQueryApplicationMetadata,
      retry: false
    }
  );

  const metadataConfiguration = useMemo<GenerationInitialConfigurationType | undefined>(
    () =>
    {
      if (localJob !== undefined || applicationMetadataQuery.isError === true)
      {
        return undefined;
      }
      return GenerationService.buildInitialConfigurationFromApplicationMetadata(
        image,
        applicationMetadataQuery.data,
        aiModels
      );
    },
    [ localJob, applicationMetadataQuery.isError, applicationMetadataQuery.data, image, aiModels ]
  );

  return {
    initialConfiguration: localJob ?? metadataConfiguration,
    isLoading: isLocalJobLoading === true || (shouldQueryApplicationMetadata === true && applicationMetadataQuery.isLoading === true)
  };
}
