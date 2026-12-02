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

/**
 * Abas da tela: compras no cartão de crédito, contas parceladas (financiamento,
 * condomínio, boleto, Pix…) e recebimentos (receitas parceladas).
 */
export type AbaParcelados = "cartao" | "contas" | "receitas";

/** Cartão = meio do tipo crédito (ou, sem tipo, com "crédito"/"cartão" no nome). */
export const ehCartao = (c: CompraParcelada): boolean => {
  const tipo = c.meioPagamento?.tipo;
  if (tipo) return tipo === "credito";
  return /cr[eé]dito|cart[aã]o/i.test(c.meioPagamento?.nome ?? "");
};

export const abaDe = (c: CompraParcelada): AbaParcelados =>
  c.tipo === "receita" ? "receitas" : ehCartao(c) ? "cartao" : "contas";

export interface FiltrosParcelados {
  aba: AbaParcelados;
  meioId: string;
  busca: string;
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const filtrarCompras = (
  compras: CompraParcelada[],
  { aba, meioId, busca }: FiltrosParcelados,
): CompraParcelada[] => {
  const q = norm(busca.trim());
  return compras.filter(
    (c) =>
      abaDe(c) === aba &&
      (!meioId || c.meioPagamento?.id === meioId) &&
      (!q || norm(`${c.descricao} ${c.categoria?.nome ?? ""}`).includes(q)),
  );
};

/** "Nubank - Cartão de Crédito" → "Nubank"; "Cartão Itaú" → "Itaú". */
export const nomeCurtoMeio = (nome: string): string =>
  nome
    .replace(/\s*[-–·]\s*cart[aã]o de cr[eé]dito\s*$/i, "")
    .replace(/^cart[aã]o( de cr[eé]dito)?\s+/i, "")
    .trim() || nome;

/**
 * Renovações: a mesma conta (mesma descrição e meio) que termina num mês e
 * volta como um parcelamento novo no mês seguinte — ex.: financiamento ou
 * condomínio lançado de 12 em 12. Devolve, para cada compra que termina, a
 * que a continua.
 */
export const renovacoes = (
  compras: CompraParcelada[],
): Map<string, CompraParcelada> => {
  const chave = (c: CompraParcelada) =>
    `${norm(c.descricao.trim())}|${c.meioPagamento?.id ?? ""}`;
  const porChave = new Map<string, CompraParcelada[]>();
  for (const c of compras) {
    const l = porChave.get(chave(c)) ?? [];
    l.push(c);
    porChave.set(chave(c), l);
  }
  const resultado = new Map<string, CompraParcelada>();
  for (const lista of porChave.values()) {
    if (lista.length < 2) continue;
    for (const c of lista) {
      const { a, m } = anoMes(c.ultimaData);
      const proximo = lista.find((d) => {
        const p = anoMes(d.primeiraData);
        return d !== c && (p.a - a) * 12 + (p.m - m) === 1;
      });
      if (proximo) resultado.set(c.grupoId, proximo);
    }
  }
  return resultado;
};

/** Compras que continuam outra (a "renovação"): somem da lista, a original mostra. */
export const continuacoes = (renov: Map<string, CompraParcelada>) =>
  new Set([...renov.values()].map((c) => c.grupoId));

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

/** Compras que acabam de verdade no mês k (sem contar as que renovam). */
export const terminamNoMes = (
  compras: CompraParcelada[],
  k: number,
  hoje: Date,
  renov: Map<string, CompraParcelada> = renovacoes(compras),
) =>
  compras.filter(
    (c) =>
      c.parcelasRestantes > 0 &&
      mesesAte(c.ultimaData, hoje) === k &&
      !renov.has(c.grupoId),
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
  renov: Map<string, CompraParcelada> = renovacoes(ativas),
): GrupoParcelados[] => {
  // A renovação aparece junto da original (uma linha só).
  const ocultas = continuacoes(renov);
  const fimDe = (c: CompraParcelada) => (renov.get(c.grupoId) ?? c).ultimaData;
  const ordenar: Record<
    OrdemParcelados,
    (a: CompraParcelada, b: CompraParcelada) => number
  > = {
    fim: (a, b) =>
      fimDe(a).localeCompare(fimDe(b)) || b.valorParcela - a.valorParcela,
    parcela: (a, b) => b.valorParcela - a.valorParcela,
    restante: (a, b) => b.valorRestante - a.valorRestante,
  };
  const lista = ativas
    .filter((c) => !ocultas.has(c.grupoId))
    .sort(ordenar[ordem]);
  const soma = (l: CompraParcelada[]) =>
    Math.round(
      l
        .flatMap((c) => [c, renov.get(c.grupoId)].filter(Boolean))
        .filter((c) => mesesComParcela(c as CompraParcelada, hoje).includes(0))
        .reduce((a, c) => a + (c as CompraParcelada).valorParcela, 0) * 100,
    ) / 100;

  if (ordem !== "fim") {
    return lista.length
      ? [{ titulo: "", compras: lista, somaMensal: soma(lista) }]
      : [];
  }
  return FAIXAS.map(([titulo, f]) => {
    const compras = lista.filter((c) => f(mesesAte(fimDe(c), hoje)));
    return { titulo, compras, somaMensal: soma(compras) };
  }).filter((g) => g.compras.length > 0);
};

/** Número da parcela da compra que cai no mês k (0 se não cai). */
export const numeroNoMes = (
  c: CompraParcelada,
  k: number,
  hoje: Date,
): number => {
  const n = c.totalParcelas - (mesesAte(c.ultimaData, hoje) - k);
  return n >= 1 && n <= c.totalParcelas ? n : 0;
};

/**
 * Lista de um mês escolhido no gráfico: só as compras com parcela naquele
 * mês, separadas entre as que acabam nele e as que continuam depois. Aqui
 * renovações aparecem como estão (a parcela do mês é de uma ou de outra).
 */
export const agruparDoMes = (
  ativas: CompraParcelada[],
  k: number,
  hoje: Date,
): GrupoParcelados[] => {
  const rotulo = rotuloMes(k, hoje, true);
  const doMes = ativas
    .filter((c) => mesesComParcela(c, hoje).includes(k))
    .sort((a, b) => b.valorParcela - a.valorParcela);
  const soma = (l: CompraParcelada[]) =>
    Math.round(l.reduce((a, c) => a + c.valorParcela, 0) * 100) / 100;
  const ultimas = doMes.filter((c) => mesesAte(c.ultimaData, hoje) === k);
  const seguem = doMes.filter((c) => mesesAte(c.ultimaData, hoje) > k);
  return [
    {
      titulo: `Última parcela em ${rotulo}`,
      compras: ultimas,
      somaMensal: soma(ultimas),
    },
    {
      titulo: `Continuam depois de ${rotulo}`,
      compras: seguem,
      somaMensal: soma(seguem),
    },
  ].filter((g) => g.compras.length > 0);
};

export interface KpisParcelados {
  esteMes: number;
  proximoMes: number;
  qtdAtivas: number;
  faltaPagar: number;
  terminamEsteMes: number;
  ultimaData: string | null;
}

export const kpisParcelados = (
  ativas: CompraParcelada[],
  hoje: Date,
): KpisParcelados => {
  const [esteMes = 0, proximoMes = 0] = projecaoMensal(ativas, hoje, 2);
  const renov = renovacoes(ativas);
  const ocultas = continuacoes(renov);
  return {
    esteMes,
    proximoMes,
    qtdAtivas: ativas.filter((c) => !ocultas.has(c.grupoId)).length,
    faltaPagar:
      Math.round(ativas.reduce((a, c) => a + c.valorRestante, 0) * 100) / 100,
    terminamEsteMes: terminamNoMes(ativas, 0, hoje, renov).length,
    ultimaData: ativas.reduce<string | null>(
      (m, c) => (!m || c.ultimaData > m ? c.ultimaData : m),
      null,
    ),
  };
};

/** "compra(s)", "conta(s)" ou "recebimento(s)", conforme a aba. */
export const nomeDaAba = (aba: AbaParcelados, n: number): string => {
  const base =
    aba === "cartao" ? "compra" : aba === "contas" ? "conta" : "recebimento";
  return n === 1 ? base : `${base}s`;
};

/** Quantas linhas a aba mostra (renovações contam como uma só). */
export const contarAtivas = (compras: CompraParcelada[]): number => {
  const ativas = compras.filter((c) => c.situacao === "ativa");
  return ativas.length - continuacoes(renovacoes(ativas)).size;
};

/** Frase do topo, em português corrente. */
export const frasePrincipal = (
  k: KpisParcelados,
  aba: AbaParcelados,
  hoje: Date,
): string => {
  if (!k.qtdAtivas) return "Nada parcelado em andamento aqui.";
  const brl = (v: number) =>
    v
      .toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      .replace(/\u00A0/g, " ");
  const onde =
    aba === "cartao"
      ? " no cartão"
      : aba === "contas"
        ? " em contas parceladas"
        : "";
  const verbo = aba === "receitas" ? "entram" : "você paga";
  const qtd = `${k.qtdAtivas} ${nomeDaAba(aba, k.qtdAtivas)}`;
  const inicio =
    aba === "receitas"
      ? `Este mês entram ${brl(k.esteMes)} de ${qtd} ${k.qtdAtivas === 1 ? "parcelado" : "parcelados"}.`
      : `Este mês ${verbo} ${brl(k.esteMes)}${onde}, em ${qtd}.`;
  const mes = rotuloMes(1, hoje, true).split("/")[0];
  const diff = Math.round((k.esteMes - k.proximoMes) * 100) / 100;
  const termina =
    k.terminamEsteMes === 1
      ? "1 acaba agora"
      : k.terminamEsteMes > 1
        ? `${k.terminamEsteMes} acabam agora`
        : "";
  const depois =
    Math.abs(diff) < 0.01
      ? ` Em ${mes} continua igual.`
      : diff > 0
        ? ` Em ${mes} cai para ${brl(k.proximoMes)}${termina ? `, porque ${termina}` : ""}.`
        : ` Em ${mes} sobe para ${brl(k.proximoMes)}, porque começa parcela nova.`;
  return inicio + depois;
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

/** Texto do fim: "acaba em fev · faltam 2", "acaba agora", "renova em jan · 12x"… */
export const resumoFim = (
  c: CompraParcelada,
  hoje: Date,
  renovacao?: CompraParcelada,
): string => {
  const k = mesesAte(c.ultimaData, hoje);
  if (c.parcelaAtual === 0)
    return `começa em ${rotuloData(c.primeiraData)} · ${c.totalParcelas}x`;
  if (renovacao && k <= 0)
    return `renova em ${rotuloData(renovacao.primeiraData)} · ${renovacao.totalParcelas}x`;
  if (k <= 0) return "acaba agora";
  const mes = rotuloData(c.ultimaData);
  return `acaba em ${mes} · ${k === 1 ? "falta 1" : `faltam ${k}`}`;
};
