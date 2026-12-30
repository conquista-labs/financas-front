import type { Patrimonio, SerieItem } from "@/domain/models";

const MESES_CURTOS = [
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

/** "2023-11-01" (ISO) ou "01/11/2023" (BR) → "11/2023" (mês/ano da aquisição). */
export const mesAno = (value: string): string => {
  const br = /^\d{2}\/(\d{2})\/(\d{4})$/.exec(value);
  if (br) return `${br[1]}/${br[2]}`;
  const iso = /^(\d{4})-(\d{2})/.exec(value);
  if (iso) return `${iso[2]}/${iso[1]}`;
  return value;
};

/** "2025-07" (mesReferencia da série) → "jul/25" para o eixo do gráfico. */
export const labelMesRef = (mesReferencia: string): string => {
  const m = /^(\d{4})-(\d{2})/.exec(mesReferencia);
  if (!m) return mesReferencia;
  const mes = MESES_CURTOS[Number(m[2]) - 1] ?? "";
  return `${mes}/${m[1].slice(2)}`;
};

/** Delta valor atual - inicial (positivo = valorizou). Sem inicial → 0. */
export const delta = (p: Patrimonio): number =>
  p.valorAtual - (p.valorInicial ?? 0);

/**
 * Mostrar o "desde a compra"? Só quando diz algo: precisa do valor de compra,
 * de diferença, de valor hoje (zerado = vendido/resgatado, a "perda" seria
 * falsa) e não pode vir da corretora (aplicações e resgates mudam o total).
 */
export const mostraVariacao = (p: Patrimonio): boolean =>
  !!p.valorInicial && !p.pluggyItemId && p.valorAtual > 0 && delta(p) !== 0;

/** Quanto se deve num passivo: o saldo devedor (o mesmo que os totais usam). */
export const valorDivida = (p: Patrimonio): number =>
  p.saldoDevedor ?? p.valorAtual;

/** Quanto de um bem financiado já é de vocês (0–100). */
export const pctDeVoces = (valor: number, divida: number): number =>
  valor > 0 ? Math.max(0, Math.min(100, ((valor - divida) / valor) * 100)) : 0;

/**
 * Quanto de uma dívida já foi pago: valor original - saldo devedor e o
 * percentual (0–100). Sem valor original não dá para saber → null.
 */
export const pagoDaDivida = (
  p: Patrimonio,
): { valor: number; pct: number } | null => {
  if (!p.valorInicial) return null;
  const valor = Math.max(0, p.valorInicial - valorDivida(p));
  return { valor, pct: Math.min(100, (valor / p.valorInicial) * 100) };
};

/**
 * Itens da lista, uma linha por coisa: o financiamento ligado a um bem não
 * aparece sozinho (vai na linha do bem). Bens primeiro (maior valor antes),
 * depois as dívidas soltas (maior dívida antes).
 */
export const linhasDaLista = (rows: Patrimonio[]): Patrimonio[] => {
  const ids = new Set(rows.map((r) => r.id));
  const ativos = rows
    .filter((r) => r.tipo === "ativo")
    .sort((a, b) => b.valorAtual - a.valorAtual);
  const passivosSoltos = rows
    .filter((r) => r.tipo === "passivo" && !(r.bemId && ids.has(r.bemId)))
    .sort((a, b) => valorDivida(b) - valorDivida(a));
  return [...ativos, ...passivosSoltos];
};

/** Grupos da página, na ordem em que aparecem. */
export type Grupo = "imoveis" | "veiculos" | "reservas" | "dividas";

export const GRUPOS: Grupo[] = ["imoveis", "reservas", "veiculos", "dividas"];

export const GRUPO_LABEL: Record<Grupo, string> = {
  imoveis: "Imóveis",
  veiculos: "Veículos",
  reservas: "Investimentos e reservas",
  dividas: "Dívidas",
};

export const COR_DO_GRUPO: Record<Grupo, string> = {
  imoveis: "#5B4BE0",
  reservas: "#12A66A",
  veiculos: "#2E8BD8",
  dividas: "#E5484D",
};

/** Botões "+ Imóvel / + Veículo…" do topo e a categoria que cada um já escolhe. */
export const NOVOS: { label: string; categoria: string }[] = [
  { label: "Imóvel", categoria: "imovel" },
  { label: "Veículo", categoria: "veiculo" },
  { label: "Investimento", categoria: "investimento" },
  { label: "Dívida", categoria: "divida" },
];

/** Fatias da barra de composição: só grupos com saldo positivo de vocês. */
export const fatiasDaBarra = (grupos: ResumoGrupo[]) =>
  grupos
    .filter((g) => g.liquido > 0)
    .map((g) => ({ grupo: g.grupo, valor: g.liquido }));

/**
 * Em que grupo um item cai. Financiamento ligado a um bem vai com o bem (a
 * casa e a dívida dela ficam juntas); dívida solta tem grupo próprio.
 */
export const grupoDoItem = (
  p: Patrimonio,
  porId: Map<string, Patrimonio>,
): Grupo => {
  if (p.tipo === "passivo") {
    const bem = p.bemId ? porId.get(p.bemId) : undefined;
    return bem ? grupoDoItem(bem, porId) : "dividas";
  }
  if (p.categoria === "imovel") return "imoveis";
  if (p.categoria === "veiculo") return "veiculos";
  // Investimento, dinheiro parado e o resto (FGTS, previdência…).
  return "reservas";
};

export interface ResumoGrupo {
  grupo: Grupo;
  /** Linhas da lista do grupo (financiamento ligado vai na linha do bem). */
  linhas: Patrimonio[];
  /** Soma do que vale (ativos). */
  valor: number;
  /** Soma do que se deve (financiamentos dos bens e dívidas soltas). */
  divida: number;
  /** valor - divida: quanto do grupo é de vocês. */
  liquido: number;
}

/** Os itens separados por grupo, com os totais de cada um (grupos vazios saem). */
export const resumoPorGrupo = (rows: Patrimonio[]): ResumoGrupo[] => {
  const porId = new Map(rows.map((r) => [r.id, r]));
  const linhas = linhasDaLista(rows);
  return GRUPOS.map((grupo) => {
    const doGrupo = rows.filter((r) => grupoDoItem(r, porId) === grupo);
    const valor = doGrupo
      .filter((r) => r.tipo === "ativo")
      .reduce((s, r) => s + r.valorAtual, 0);
    const divida = doGrupo
      .filter((r) => r.tipo === "passivo")
      .reduce((s, r) => s + valorDivida(r), 0);
    return {
      grupo,
      linhas: linhas.filter((r) => grupoDoItem(r, porId) === grupo),
      valor,
      divida,
      liquido: valor - divida,
    };
  }).filter((g) => g.linhas.length > 0);
};

export interface EvolucaoPoint {
  mes: string;
  ativos: number;
  liquido: number;
  passivos: number;
  /** Mês sem registro completo (a linha sai tracejada). */
  estimado: boolean;
}

/** Converte as séries da API no formato consumido pelo Recharts LineChart. */
export const toEvolucaoPoints = (series: SerieItem[]): EvolucaoPoint[] =>
  series.map((s) => ({
    mes: labelMesRef(s.mesReferencia),
    ativos: s.totalAtivos,
    liquido: s.patrimonioLiquido,
    passivos: s.totalPassivos,
    estimado: s.estimado ?? false,
  }));

/**
 * Quanto o líquido mudou, só entre meses registrados de verdade: um mês
 * estimado usa valores de outra data, e a diferença seria inventada. Null
 * enquanto não houver dois meses registrados.
 */
export const variacaoRegistrada = (
  pontos: EvolucaoPoint[],
): { valor: number; desde: string; periodoTodo: boolean } | null => {
  const i = pontos.findIndex((p) => !p.estimado);
  const fim = pontos[pontos.length - 1];
  if (i < 0 || i >= pontos.length - 1 || fim.estimado) return null;
  return {
    valor: fim.liquido - pontos[i].liquido,
    desde: pontos[i].mes,
    periodoTodo: i === 0,
  };
};

export interface Trecho {
  de: number;
  ate: number;
  tracejado: boolean;
}

/**
 * Divide a linha em trechos cheios e tracejados. `null` = mês sem valor: a
 * linha passa por cima dele, tracejada.
 */
export const trechosDaLinha = (
  meses: ({ estimado: boolean } | null)[],
): Trecho[] => {
  const com = meses.flatMap((m, i) => (m ? [{ i, estimado: m.estimado }] : []));
  return com.slice(1).map((b, k) => ({
    de: com[k].i,
    ate: b.i,
    tracejado: com[k].estimado || b.estimado || b.i - com[k].i > 1,
  }));
};

/** Janela padrão do gráfico de evolução: últimos 12 meses até hoje. */
export const evolucaoRange = (hoje: Date) => {
  const fim = new Date(
    Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 0),
  );
  const inicio = new Date(
    Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 11, 1),
  );
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return {
    dataInicio: iso(inicio),
    dataFim: iso(fim),
    granularidade: "mensal" as const,
  };
};

type Posicao = NonNullable<Patrimonio["posicoes"]>[number];

const ROTULO_SUBTIPO: Record<string, string> = {
  CDB: "CDB",
  LCI: "LCI",
  LCA: "LCA",
  LC: "LC",
  LF: "Letra financeira",
  CRI: "CRI",
  CRA: "CRA",
  DEBENTURES: "Debênture",
  CORPORATE_DEBT: "Crédito privado",
  TREASURY: "Tesouro Direto",
  STOCK: "Ação",
  BDR: "BDR",
  REAL_ESTATE_FUND: "FII",
  DERIVATIVES: "Derivativo",
  OPTION: "Opção",
  ETF: "ETF",
  INVESTMENT_FUND: "Fundo",
  MULTIMARKET_FUND: "Fundo multimercado",
  FIXED_INCOME_FUND: "Fundo de renda fixa",
  STOCK_FUND: "Fundo de ações",
  ETF_FUND: "Fundo de ETF",
  OFFSHORE_FUND: "Fundo no exterior",
  FIP_FUND: "FIP",
  EXCHANGE_FUND: "Fundo cambial",
  FI_INFRA: "Fundo de infraestrutura",
  FI_AGRO: "Fiagro",
  STRUCTURED_NOTE: "COE",
  RETIREMENT: "Previdência",
};

const ROTULO_TIPO: Record<string, string> = {
  FIXED_INCOME: "Renda fixa",
  MUTUAL_FUND: "Fundo",
  EQUITY: "Renda variável",
  ETF: "ETF",
  COE: "COE",
  SECURITY: "Previdência",
};

/** Nome do produto em português: "CDB", "Tesouro Direto", "FII"… */
export const rotuloPosicao = (p: Pick<Posicao, "tipo" | "subtipo">): string =>
  (p.subtipo && ROTULO_SUBTIPO[p.subtipo]) || ROTULO_TIPO[p.tipo] || "Outro";

const pct = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Abaixo disto, "taxa" sobre CDI/SELIC é um acréscimo, não um percentual. */
const MENOR_PCT_DO_INDEXADOR = 20;

/**
 * Taxa contratada como se fala: "110% do CDI", "SELIC + 0,1%", "IPCA + 6,2% a.a.",
 * "12,5% a.a.". Null quando a corretora não informa.
 */
export const taxaDaPosicao = (
  p: Pick<Posicao, "taxa" | "indexador" | "taxaPrefixada">,
): string | null => {
  const ind = p.indexador?.toUpperCase() ?? null;
  const { taxa, taxaPrefixada: pre } = p;
  if (ind && taxa != null && /CDI|SELIC|\bDI\b/.test(ind))
    return taxa < MENOR_PCT_DO_INDEXADOR
      ? `${ind} + ${pct(taxa)}%`
      : `${pct(taxa)}% do ${ind}`;
  if (ind && pre != null) return `${ind} + ${pct(pre)}% a.a.`;
  if (ind && taxa != null) return `${ind} + ${pct(taxa)}%`;
  if (pre != null) return `${pct(pre)}% a.a.`;
  return ind;
};

/**
 * Sem o valor aplicado da corretora, usa o que o casal informou à mão (e o
 * rendimento sai da diferença). O da corretora, quando existe, vale mais.
 */
export const comValorInformado = (p: Posicao): Posicao =>
  p.valorAplicado || !p.valorInformado
    ? p
    : {
        ...p,
        valorAplicado: p.valorInformado,
        rendimento: p.rendimento ?? p.saldo - p.valorInformado,
      };

/** Soma do aplicado e do rendimento das posições que informam (null se nenhuma). */
export const totaisDasPosicoes = (posicoes: Posicao[]) => {
  const soma = (k: "valorAplicado" | "rendimento") => {
    const vs = posicoes
      .map((p) => p[k])
      .filter((v): v is number => typeof v === "number");
    return vs.length ? vs.reduce((a, b) => a + b, 0) : null;
  };
  return { aplicado: soma("valorAplicado"), rendimento: soma("rendimento") };
};

/** Snapshots (mais novo antes, valor pode vir como string) → série em ordem. */
export const serieDoHistorico = (
  snapshots: { mesReferencia: string; valor: number | string }[] = [],
) =>
  [...snapshots]
    .map((s) => ({ mes: s.mesReferencia, valor: Number(s.valor) }))
    .filter((s) => Number.isFinite(s.valor))
    .sort((a, b) => a.mes.localeCompare(b.mes));

/** Evolução diária, do dia mais antigo ao mais novo ("2026-11-26"). */
export const serieDiaria = (
  valores: { data: string; valor: number | string }[] = [],
) =>
  [...valores]
    .map((v) => ({ dia: v.data.slice(0, 10), valor: Number(v.valor) }))
    .filter((v) => Number.isFinite(v.valor))
    .sort((a, b) => a.dia.localeCompare(b.dia));

/** "2026-11-26" → "26/11". */
export const diaMesCurto = (dia: string) =>
  `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** "faltam 3 anos e 2 meses" a partir dos meses restantes. */
export const prazo = (meses?: number | null) => {
  if (meses == null) return null;
  if (meses <= 0) return "vencido";
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  const partes = [
    a ? `${a} ${a === 1 ? "ano" : "anos"}` : "",
    m ? `${m} ${m === 1 ? "mês" : "meses"}` : "",
  ].filter(Boolean);
  return `${meses === 1 ? "falta" : "faltam"} ${partes.join(" e ")}`;
};
