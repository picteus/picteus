import { useMutation, UseMutationResult, useQuery, useQueryClient, UseQueryResult } from "@tanstack/react-query";
import {
  Extension,
  MarketplaceApiMarketplaceInstallRequest,
  MarketplaceApiMarketplaceUpdateRequest,
  MarketplaceExtension,
  MarketplaceExtensionDetails
} from "@picteus/ws-client";

import { MarketplaceService } from "app/services";
import { queryKeys } from "app/query";


export function useMarketplaceExtensions(): UseQueryResult<MarketplaceExtension[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.marketplace.list,
      queryFn: (): Promise<MarketplaceExtension[]> =>
      {
        return MarketplaceService.list();
      }
    }
  );
}

export function useMarketplaceExtensionDetails(id: string): UseQueryResult<MarketplaceExtensionDetails, Error>
{
  return useQuery(
    {
      queryKey: queryKeys.marketplace.detail(id),
      queryFn: (): Promise<MarketplaceExtensionDetails> =>
      {
        return MarketplaceService.get({ id });
      },
      enabled: id.length > 0
    }
  );
}

export function useInstallMarketplaceExtensionMutation(): UseMutationResult<
  Extension,
  Error,
  MarketplaceApiMarketplaceInstallRequest
>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: MarketplaceApiMarketplaceInstallRequest): Promise<Extension> =>
      {
        return MarketplaceService.install(parameters);
      },
      onSuccess: (): void =>
      {
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.activities });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.reports });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.aiModels });
      }
    }
  );
}

export function useUpdateMarketplaceExtensionMutation(): UseMutationResult<
  Extension,
  Error,
  MarketplaceApiMarketplaceUpdateRequest
>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: MarketplaceApiMarketplaceUpdateRequest): Promise<Extension> =>
      {
        return MarketplaceService.update(parameters);
      },
      onSuccess: (updatedExtension: Extension): void =>
      {
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.detail(updatedExtension.manifest.id) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.activities });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.reports });
        void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.aiModels });
        void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.detail(updatedExtension.manifest.id) });
      }
    }
  );
}
