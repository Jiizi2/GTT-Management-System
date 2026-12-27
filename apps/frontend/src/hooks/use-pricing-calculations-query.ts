import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createPricingWorksheetInBackend,
  deletePricingWorksheetInBackend,
  fetchPricingWorksheetsFromBackend,
  updatePricingWorksheetInBackend,
  type CreatePricingWorksheetPayload,
  type UpdatePricingWorksheetPayload,
} from "./use-pricing-calculations-backend";
import type { PackagePricingWorksheet } from "../shared/package-pricing";
import { pricingCalculationQueryKeys } from "../shared/query-keys";

export function usePricingWorksheetsQuery() {
  return useQuery({
    queryKey: pricingCalculationQueryKeys.list,
    queryFn: ({ signal }) => fetchPricingWorksheetsFromBackend({ signal }),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useCreatePricingWorksheetMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreatePricingWorksheetPayload) => createPricingWorksheetInBackend(payload),
    retry: false,
    onSuccess: async (created) => {
      queryClient.setQueryData<PackagePricingWorksheet[] | undefined>(
        pricingCalculationQueryKeys.list,
        (current) => (current ? [...current, created] : [created]),
      );
      await queryClient.invalidateQueries({ queryKey: pricingCalculationQueryKeys.all });
    },
  });
}

export function useUpdatePricingWorksheetMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      worksheetId,
      payload,
    }: {
      worksheetId: string;
      payload: UpdatePricingWorksheetPayload;
    }) => updatePricingWorksheetInBackend(worksheetId, payload),
    retry: false,
    onSuccess: async (updated) => {
      queryClient.setQueryData<PackagePricingWorksheet[] | undefined>(
        pricingCalculationQueryKeys.list,
        (current) =>
          current ? current.map((item) => (item.id === updated.id ? updated : item)) : [updated],
      );
      await queryClient.invalidateQueries({ queryKey: pricingCalculationQueryKeys.all });
    },
  });
}

export function useDeletePricingWorksheetMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (worksheetId: string) => deletePricingWorksheetInBackend(worksheetId),
    retry: false,
    onSuccess: async (_, worksheetId) => {
      queryClient.setQueryData<PackagePricingWorksheet[] | undefined>(
        pricingCalculationQueryKeys.list,
        (current) => (current ? current.filter((item) => item.id !== worksheetId) : current),
      );
      await queryClient.invalidateQueries({ queryKey: pricingCalculationQueryKeys.all });
    },
  });
}
