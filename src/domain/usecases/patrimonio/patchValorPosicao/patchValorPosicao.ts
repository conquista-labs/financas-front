export interface PatchValorPosicaoUseCase {
  patch: (
    params: PatchValorPosicaoParams,
    body: PatchValorPosicaoRequest,
  ) => Promise<PatchValorPosicaoModel>;
}

export type PatchValorPosicaoParams = { id: string };

/** Quanto foi colocado na aplicação; null apaga. */
export type PatchValorPosicaoRequest = { valor: number | null };

export type PatchValorPosicaoModel = {
  data: {
    id: string;
    valorInformado: number | null;
    valorInformadoEm: string | null;
  };
};
