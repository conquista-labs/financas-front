import { useQueries } from "@tanstack/react-query";

import type { Patrimonio } from "@/domain/models";
import { makeGetPatrimonioIdFactory } from "@/main/factories/usecases";

import { serieDoHistorico } from "../patrimony.helpers";
import { diaLocal, evolucaoDosItens } from "./investimentos.helpers";

/**
 * Evolução mensal só dos investimentos. A API dá a evolução do patrimônio
 * inteiro; aqui soma-se o histórico de cada item (mesma chave de cache do
 * painel de detalhes).
 */
export const useEvolucaoInvestimentos = (itens: Patrimonio[]) => {
  const consultas = useQueries({
    queries: itens.map(({ id }) => ({
      queryKey: ["get-patrimonio", { id }],
      queryFn: () => makeGetPatrimonioIdFactory().get({ id }),
    })),
  });
  const historico = new Map(
    itens.map((item, i) => [
      item.id,
      serieDoHistorico(consultas[i].data?.data?.snapshots),
    ]),
  );
  return {
    isLoading: consultas.some((c) => c.isLoading),
    // Sem um dos históricos a soma sairia errada: melhor avisar.
    isError: consultas.some((c) => c.isError),
    meses: evolucaoDosItens(itens, historico, diaLocal(new Date()).slice(0, 7)),
  };
};
