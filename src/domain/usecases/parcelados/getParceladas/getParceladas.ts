import type { GetParceladasResponse } from "@/domain/models";

export interface GetParceladasUseCase {
  get: (params?: GetParceladasParams) => Promise<GetParceladasModel>;
}

export type GetParceladasModel = GetParceladasResponse;

export type GetParceladasParams = {
  /** Meses para trás com compras já quitadas (padrão da API: 6). */
  mesesQuitadas?: number;
};
