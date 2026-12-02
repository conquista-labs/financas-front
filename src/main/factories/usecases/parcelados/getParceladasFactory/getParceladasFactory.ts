import { GetParceladas } from "@/data/usecases";
import type { GetParceladasUseCase } from "@/domain/usecases";
import { makeAuthorizeHttpClient } from "@/main/factories/decorators";
import { makeApiUrl } from "@/main/factories/http";

export const makeGetParceladasFactory = (): GetParceladasUseCase =>
  new GetParceladas(
    makeApiUrl("/transacoes/parceladas"),
    makeAuthorizeHttpClient(),
  );
