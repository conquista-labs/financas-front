import type { UseQueryOptions } from "@tanstack/react-query";

import type { GetParceladasModel } from "@/domain/usecases";

export type UseGetParceladasOptions = Omit<
  UseQueryOptions<GetParceladasModel, unknown, GetParceladasModel>,
  "queryKey" | "queryFn"
>;
