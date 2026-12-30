import { PatchValorPosicao } from "@/data/usecases";
import type { PatchValorPosicaoUseCase } from "@/domain/usecases";
import { makeAuthorizeHttpClient } from "@/main/factories/decorators";
import { makeApiUrl } from "@/main/factories/http";

export const makePatchValorPosicaoFactory = (): PatchValorPosicaoUseCase =>
  new PatchValorPosicao(
    makeApiUrl("/patrimonios/posicoes/:id/valor"),
    makeAuthorizeHttpClient(),
  );
