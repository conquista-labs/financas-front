import type { CompraParcelada } from "@/domain/models";

/**
 * Regras da visão "Agenda · Parcelados". A API já entrega cada compra com a
 * posição (parcelaAtual/parcelasRestantes) e as datas; aqui só agregamos para
 * os KPIs, o gráfico de meses, os grupos da lista e o quadro de parcelas.
 * Meses são contados a partir do mês de `hoje` (0 = este mês).
 */

const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/** Ano e mês (0-11) de uma data AAAA-MM-DD, sem passar por fuso. */
const anoMes = (iso: string) => {
  const [a, m] = iso.split("-").map(Number);
  return { a, m: m - 1 };
};

/** Quantos meses de `hoje` até a data AAAA-MM-DD (negativo = passado). */
export const mesesAte = (iso: string, hoje: Date): number => {
  const { a, m } = anoMes(iso);
  return (a - hoje.getFullYear()) * 12 + (m - hoje.getMonth());
};

/** Rótulo curto do mês k a partir de hoje: "dez", "jan/27"… */
export const rotuloMes = (k: number, hoje: Date, longo = false): string => {
  const total = hoje.getMonth() + k;
  const ano = hoje.getFullYear() + Math.floor(total / 12);
  const mes = ((total % 12) + 12) % 12;
  if (longo) return `${MESES[mes]}/${ano}`;
  return mes === 0 || k === 0
    ? `${MESES[mes]}/${String(ano).slice(2)}`
    : MESES[mes];
};

/** Rótulo "mai/2027" de uma data AAAA-MM-DD. */
export const rotuloData = (iso: string): string => {
  const { a, m } = anoMes(iso);
  return `${MESES[m]}/${a}`;
};

export type FiltroTipo = "despesa" | "receita";

export interface FiltrosParcelados {
  tipo: FiltroTipo;
  meioId: string;
  busca: string;
}

const norm = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Despesa = tudo que não é receita (inclui compras sem categoria). */
export const ehDoTipo = (c: CompraParcelada, tipo: FiltroTipo) =>
  tipo === "receita" ? c.tipo === "receita" : c.tipo !== "receita";

export const filtrarCompras = (
  compras: CompraParcelada[],
  { tipo, meioId, busca }: FiltrosParcelados,
): CompraParcelada[] => {
  const q = norm(busca.trim());
  return compras.filter(
    (c) =>
      ehDoTipo(c, tipo) &&
      (!meioId || c.meioPagamento?.id === meioId) &&
      (!q || norm(`${c.descricao} ${c.categoria?.nome ?? ""}`).includes(q)),
  );
};

/** Meses (a partir de hoje) em que a compra ainda tem parcela. */
export const mesesComParcela = (c: CompraParcelada, hoje: Date): number[] => {
  if (c.parcelasRestantes <= 0) return [];
  const fim = mesesAte(c.ultimaData, hoje);
  const inicio = fim - c.parcelasRestantes + 1;
  return Array.from({ length: c.parcelasRestantes }, (_, i) => inicio + i);
};

/** Soma das parcelas que caem em cada um dos próximos `n` meses (0 = este). */
export const projecaoMensal = (
  compras: CompraParcelada[],
  hoje: Date,
  n = 12,
): number[] => {
  const meses = Array.from({ length: n }, () => 0);
  for (const c of compras) {
    for (const k of mesesComParcela(c, hoje)) {
      if (k >= 0 && k < n) meses[k] += c.valorParcela;
    }
  }
  return meses.map((v) => Math.round(v * 100) / 100);
};

/** Compras cuja última parcela cai no mês k. */
export const terminamNoMes = (
  compras: CompraParcelada[],
  k: number,
  hoje: Date,
) =>
  compras.filter(
    (c) => c.parcelasRestantes > 0 && mesesAte(c.ultimaData, hoje) === k,
  );

export interface GrupoParcelados {
  titulo: string;
  compras: CompraParcelada[];
  somaMensal: number;
}

const FAIXAS: [string, (k: number) => boolean][] = [
  ["Terminam este mês", (k) => k <= 0],
  ["Próximos 3 meses", (k) => k >= 1 && k <= 3],
  ["De 4 a 6 meses", (k) => k >= 4 && k <= 6],
  ["Mais de 6 meses", (k) => k > 6],
];

export type OrdemParcelados = "fim" | "parcela" | "restante";

/**
 * Agrupa as compras ativas pelo mês da última parcela. Em "fim" separa em
 * faixas; nas outras ordens devolve um grupo só, sem título.
 */
export const agruparAtivas = (
  ativas: CompraParcelada[],
  ordem: OrdemParcelados,
  hoje: Date,
): GrupoParcelados[] => {
  const ordenar: Record<
    OrdemParcelados,
    (a: CompraParcelada, b: CompraParcelada) => number
  > = {
    fim: (a, b) =>
      a.ultimaData.localeCompare(b.ultimaData) ||
      b.valorParcela - a.valorParcela,
    parcela: (a, b) => b.valorParcela - a.valorParcela,
    restante: (a, b) => b.valorRestante - a.valorRestante,
  };
  const lista = [...ativas].sort(ordenar[ordem]);
  const soma = (l: CompraParcelada[]) =>
    Math.round(
      l
        .filter((c) => mesesComParcela(c, hoje).includes(0))
        .reduce((a, c) => a + c.valorParcela, 0) * 100,
    ) / 100;

  if (ordem !== "fim") {
    return lista.length
      ? [{ titulo: "", compras: lista, somaMensal: soma(lista) }]
      : [];
  }
  return FAIXAS.map(([titulo, f]) => {
    const compras = lista.filter((c) => f(mesesAte(c.ultimaData, hoje)));
    return { titulo, compras, somaMensal: soma(compras) };
  }).filter((g) => g.compras.length > 0);
};

export interface KpisParcelados {
  esteMes: number;
  qtdAtivas: number;
  faltaPagar: number;
  liberaMesQueVem: number;
  terminamEsteMes: number;
  ultimaData: string | null;
}

export const kpisParcelados = (
  ativas: CompraParcelada[],
  hoje: Date,
): KpisParcelados => {
  const [esteMes = 0, proximo = 0] = projecaoMensal(ativas, hoje, 2);
  return {
    esteMes,
    qtdAtivas: ativas.length,
    faltaPagar:
      Math.round(ativas.reduce((a, c) => a + c.valorRestante, 0) * 100) / 100,
    liberaMesQueVem: Math.round((esteMes - proximo) * 100) / 100,
    terminamEsteMes: terminamNoMes(ativas, 0, hoje).length,
    ultimaData: ativas.reduce<string | null>(
      (m, c) => (!m || c.ultimaData > m ? c.ultimaData : m),
      null,
    ),
  };
};

/** Parcelas deste mês somadas por meio de pagamento, do maior para o menor. */
export const porMeioEsteMes = (ativas: CompraParcelada[], hoje: Date) => {
  const mapa = new Map<string, { id: string; nome: string; valor: number }>();
  for (const c of ativas) {
    if (!mesesComParcela(c, hoje).includes(0)) continue;
    const id = c.meioPagamento?.id ?? "sem-meio";
    const atual = mapa.get(id) ?? {
      id,
      nome: c.meioPagamento?.nome ?? "Sem meio",
      valor: 0,
    };
    atual.valor += c.valorParcela;
    mapa.set(id, atual);
  }
  return [...mapa.values()]
    .map((m) => ({ ...m, valor: Math.round(m.valor * 100) / 100 }))
    .sort((a, b) => b.valor - a.valor);
};

export type EstadoParcela = "paga" | "doMes" | "aVencer";

/** Quadro 1..total com o mês e o estado de cada parcela (pela data). */
export const quadroDeParcelas = (c: CompraParcelada, hoje: Date) => {
  const fim = mesesAte(c.ultimaData, hoje);
  return Array.from({ length: c.totalParcelas }, (_, i) => {
    const numero = i + 1;
    const k = fim - (c.totalParcelas - numero);
    const estado: EstadoParcela =
      k < 0 ? "paga" : k === 0 ? "doMes" : "aVencer";
    return { numero, k, mes: rotuloMes(k, hoje).split("/")[0], estado };
  });
};

/** Texto "faltam 6 · até mai/2027" (sem contar a deste mês), "última parcela" ou "começa em…". */
export const resumoFim = (c: CompraParcelada, hoje: Date): string => {
  const k = mesesAte(c.ultimaData, hoje);
  if (c.parcelaAtual === 0)
    return `começa em ${rotuloData(c.primeiraData)} · ${c.totalParcelas}x`;
  if (k <= 0) return "última parcela";
  // Depois da deste mês, uma por mês até a última.
  return `${k === 1 ? "falta 1" : `faltam ${k}`} · até ${rotuloData(c.ultimaData)}`;
};
