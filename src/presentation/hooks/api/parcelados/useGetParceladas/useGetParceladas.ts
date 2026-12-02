import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import type {
  GetParceladasModel,
  GetParceladasParams,
} from "@/domain/usecases";
import { makeGetParceladasFactory } from "@/main/factories/usecases";

import type { UseGetParceladasOptions } from "./useGetParceladas.types";

export const useGetParceladas = (
  params: GetParceladasParams = {},
  options?: UseGetParceladasOptions,
): UseQueryResult<GetParceladasModel, unknown> => {
  const getParceladas = makeGetParceladasFactory();

  return useQuery({
    queryKey: ["get-parceladas", params],
    queryFn: () => getParceladas.get(params),
    ...options,
  });
};
