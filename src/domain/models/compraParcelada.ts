/**
 * Compra parcelada agrupada pela API (`GET /transacoes/parceladas`).
 * Valores em reais, sempre positivos. Datas no formato AAAA-MM-DD.
 */
export interface CompraParcelada {
  grupoId: string;
  descricao: string;
  categoria: {
    id: string;
    nome: string;
    cor: string | null;
    tipo: string | null;
  } | null;
  pessoa: { id: string; nome: string } | null;
  /** `tipo`: credito, debito, pix, dinheiro, boleto ou outro. */
  meioPagamento: { id: string; nome: string; tipo?: string | null } | null;
  /** Tipo da categoria: despesa ou receita (null = sem categoria). */
  tipo: "despesa" | "receita" | null;
  valorParcela: number;
  totalParcelas: number;
  /** Parcela do mês atual; se não há, a última que já passou (0 = não começou). */
  parcelaAtual: number;
  /** Parcelas do mês atual em diante, incluindo a deste mês (0 = quitada). */
  parcelasRestantes: number;
  valorTotal: number;
  valorPago: number;
  valorRestante: number;
  primeiraData: string;
  ultimaData: string;
  situacao: "ativa" | "quitada";
  /** Parcelas que existem no banco (pode faltar alguma). */
  parcelas: {
    id: string;
    numero: number;
    data: string;
    valor: number;
    status: string;
  }[];
}

export interface GetParceladasResponse {
  message: string;
  data: CompraParcelada[];
}
