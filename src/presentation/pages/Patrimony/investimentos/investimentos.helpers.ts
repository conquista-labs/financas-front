import type { Patrimonio } from "@/domain/models";

import {
  grupoDoItem,
  mesAno,
  rotuloPosicao,
  taxaDaPosicao,
} from "../patrimony.helpers";

type Posicao = NonNullable<Patrimonio["posicoes"]>[number];

export type Classe = "rf" | "fundos" | "bolsa" | "reservas" | "outros";

export const CLASSES: { id: Classe; label: string; cor: string }[] = [
  { id: "rf", label: "Renda fixa", cor: "#12A66A" },
  { id: "fundos", label: "Fundos", cor: "#2E8BD8" },
  { id: "bolsa", label: "Bolsa", cor: "#5B4BE0" },
  { id: "reservas", label: "Reservas", cor: "#F5B301" },
  { id: "outros", label: "Outros", cor: "#8E8C93" },
];

export const LANCADO_A_MAO = "Lançado à mão";

/** Uma linha da tela: uma posição da corretora ou um item lançado à mão. */
export interface Aplicacao {
  id: string;
  /** Patrimônio de onde veio (é ele que se edita). */
  item: Patrimonio;
  nome: string;
  /** Como a corretora chama, quando o nome da lista foi encurtado. */
  nomeOriginal: string | null;
  classe: Classe;
  produto: string;
  taxa: string | null;
  onde: string;
  valor: number;
  /** Quanto colocaram. Null = ninguém informou. */
  aplicado: number | null;
  rendeu: number | null;
  valorBruto: number | null;
  impostos: number | null;
  isentoIr: boolean;
  desde: string | null;
  vence: string | null;
  carenciaAte: string | null;
  manual: boolean;
  /** Onde salvar o valor colocado. Null = a corretora informa (ou não dá). */
  informarEm: "item" | "posicao" | null;
  /** ISO — quando informaram à mão o valor de uma posição da corretora. */
  informadoEm: string | null;
}

// prettier-ignore
const SIGLAS = new Set([
  "CDB", "LCI", "LCA", "LC", "LF", "CRI", "CRA", "ETF", "FII", "BDR", "XP",
  "BTG", "BB", "BNP", "BV", "BMG", "DI", "CDI", "RF", "IPCA", "SP", "S&P",
]);

/** "BANCO INTER" → "Banco Inter". Só mexe no que veio todo em maiúsculas. */
const semGritar = (t: string): string =>
  t !== t.toUpperCase()
    ? t
    : t
        .split(/\s+/)
        .map((p) =>
          SIGLAS.has(p) || /\d/.test(p)
            ? p
            : /^(DE|DA|DO|DAS|DOS|E)$/.test(p)
              ? p.toLowerCase()
              : p.charAt(0) + p.slice(1).toLowerCase(),
        )
        .join(" ");

const TESOUROS: [RegExp, string][] = [
  [/\bLFT\b|TESOURO SELIC/, "Tesouro Selic"],
  [/NTN-?B PRINC|TESOURO IPCA\+?(?!.*JUROS)/, "Tesouro IPCA+"],
  [/NTN-?B|TESOURO IPCA/, "Tesouro IPCA+ com juros"],
  [/NTN-?F|TESOURO PREFIXADO.*JUROS/, "Tesouro Prefixado com juros"],
  [/\bLTN\b|TESOURO PREFIXADO/, "Tesouro Prefixado"],
];

/** Razão social de financeira, do ramo em diante ("… Financeira S.A. Crédito…"). */
const RAZAO_SOCIAL =
  /\s+(?:FINANCEIRA|SCFI|CFI|SOCIEDADE DE CR[EÉ]DITO|CR[EÉ]DITO,? FINANCIAMENTO)(?=[\s,]|$).*$/i;

/**
 * Nome curto para a lista: "LFT" → "Tesouro Selic 2029", "CDB - BANCO INTER
 * S.A." → "CDB Banco Inter 2027", "Riza Lotus FIF RF - Referenciada DI" →
 * "Riza Lotus". O que não reconhece fica como veio.
 */
export const nomeCurto = (
  p: Pick<Posicao, "nome" | "tipo" | "subtipo" | "dataVencimento">,
): string => {
  const nome = p.nome.trim();
  const ano = p.dataVencimento?.slice(0, 4) ?? "";
  const comAno = (t: string) => (ano && !t.includes(ano) ? `${t} ${ano}` : t);

  if (p.subtipo === "TREASURY" || p.tipo === "FIXED_INCOME") {
    const tesouro = TESOUROS.find(([re]) => re.test(nome.toUpperCase()));
    if (tesouro) return comAno(tesouro[1]);
  }
  if (p.tipo === "MUTUAL_FUND") {
    const antes = nome.split(/\s+(?:FIF|FIC|FIRF|FIM|FIA|FI|FUNDO DE)\b/i)[0];
    return semGritar(antes.trim() || nome);
  }
  if (p.tipo === "FIXED_INCOME") {
    const limpo = nome
      .replace(/\s+-\s+/g, " ")
      .replace(/\s+S[./]?\s?A\.?(?=\s|$)/gi, "")
      .trim();
    const semRazao = limpo.replace(RAZAO_SOCIAL, "");
    // Só o produto ("CDB") não diz de quem é: aí fica o nome inteiro.
    const curto = semRazao.includes(" ") ? semRazao : limpo;
    return comAno(semGritar(curto || nome));
  }
  // "CI" = cota: sobra do cadastro da bolsa, não faz parte do nome.
  return semGritar(nome.replace(/\s+CI$/, ""));
};

const classeDaPosicao = (p: Posicao): Classe => {
  switch (p.tipo) {
    case "FIXED_INCOME":
      return "rf";
    case "MUTUAL_FUND":
      return "fundos";
    case "EQUITY":
    case "ETF":
      return "bolsa";
    default:
      return "outros";
  }
};

const positivo = (v?: number | null): number | null =>
  typeof v === "number" && v > 0 ? v : null;

/** Rendeu: o que a corretora informa; senão, vale hoje − colocado. */
const rendimentoDe = (
  valor: number,
  aplicado: number | null,
  informado?: number | null,
): number | null => informado ?? (aplicado === null ? null : valor - aplicado);

/** Itens do patrimônio que entram na tela (o grupo "Investimentos e reservas"). */
export const itensDeInvestimento = (rows: Patrimonio[]): Patrimonio[] => {
  const porId = new Map(rows.map((r) => [r.id, r]));
  return rows.filter(
    (r) => r.tipo === "ativo" && grupoDoItem(r, porId) === "reservas",
  );
};

/** Abre cada conexão nas posições dela; o que é lançado à mão vira uma linha. */
export const aplicacoesDe = (itens: Patrimonio[]): Aplicacao[] =>
  itens
    .flatMap((item): Aplicacao[] => {
      if (item.pluggyItemId && item.posicoes?.length)
        return item.posicoes.map((p) => {
          const nome = nomeCurto(p);
          // O da corretora vem primeiro; o informado à mão cobre a falta dele.
          const daCorretora = positivo(p.valorAplicado);
          const aplicado = daCorretora ?? positivo(p.valorInformado);
          return {
            id: p.id,
            item,
            nome,
            nomeOriginal: nome === p.nome.trim() ? null : p.nome,
            classe: classeDaPosicao(p),
            produto: rotuloPosicao(p),
            taxa: taxaDaPosicao(p),
            onde: item.descricao,
            valor: p.saldo,
            aplicado,
            rendeu: rendimentoDe(p.saldo, aplicado, p.rendimento),
            valorBruto: positivo(p.valorBruto),
            impostos: positivo(p.impostos),
            isentoIr: !!p.isentoIr,
            desde: p.dataAplicacao ?? null,
            vence: p.dataVencimento ?? null,
            carenciaAte: p.carenciaAte ?? null,
            manual: false,
            informarEm: daCorretora === null ? "posicao" : null,
            informadoEm:
              daCorretora === null && aplicado !== null
                ? (p.valorInformadoEm ?? null)
                : null,
          };
        });
      const manual = !item.pluggyItemId;
      const aplicado = manual ? positivo(item.valorInicial) : null;
      return [
        {
          id: item.id,
          item,
          nome: item.descricao,
          nomeOriginal: null,
          classe: item.categoria === "investimento" ? "outros" : "reservas",
          produto: item.categoriaFormatada,
          taxa: null,
          onde: manual ? LANCADO_A_MAO : item.descricao,
          valor: item.valorAtual,
          aplicado,
          rendeu: rendimentoDe(item.valorAtual, aplicado),
          valorBruto: null,
          impostos: null,
          isentoIr: false,
          desde: item.dataAquisicao,
          vence: item.dataVencimento ?? null,
          carenciaAte: null,
          manual,
          informarEm: manual ? "item" : null,
          informadoEm: null,
        },
      ];
    })
    // Zerado = resgatado: não é mais uma aplicação.
    .filter((a) => a.valor > 0);

const somar = (l: Aplicacao[], v: (a: Aplicacao) => number) =>
  l.reduce((s, a) => s + v(a), 0);

/**
 * Totais do topo. Quem não tem o valor colocado fica fora de "colocaram" e
 * "rendeu" (senão o saldo inteiro pareceria lucro) e volta em `faltam`.
 */
export const totaisDasAplicacoes = (l: Aplicacao[]) => {
  const com = l.filter((a) => a.aplicado !== null);
  const colocado = somar(com, (a) => a.aplicado ?? 0);
  const rendeu = somar(com, (a) => a.rendeu ?? 0);
  return {
    total: somar(l, (a) => a.valor),
    colocado: com.length ? colocado : null,
    rendeu: com.length ? rendeu : null,
    pct: colocado > 0 ? (rendeu / colocado) * 100 : null,
    faltam: l.filter((a) => a.aplicado === null),
  };
};

/** Quanto há em cada classe (as vazias saem). */
export const divisaoPorClasse = (l: Aplicacao[]) => {
  const total = somar(l, (a) => a.valor);
  return CLASSES.map((c) => {
    const valor = somar(
      l.filter((a) => a.classe === c.id),
      (a) => a.valor,
    );
    return { ...c, valor, pct: total > 0 ? (valor / total) * 100 : 0 };
  }).filter((c) => c.valor > 0);
};

/** "2026-12-30" no fuso do aparelho. */
export const diaLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const isoDe = (data: string): string => {
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : data.slice(0, 10);
};

/** "2029-03-01" → "01/03/2029". */
export const dataBr = (data: string): string =>
  isoDe(data).split("-").reverse().join("/");

export const diasAte = (data: string, hoje: string): number =>
  Math.round((Date.parse(isoDe(data)) - Date.parse(hoje)) / 864e5);

/** "hoje", "24 dias", "3 meses", "2 anos". */
export const faltaTexto = (dias: number): string => {
  if (dias === 0) return "hoje";
  if (dias <= 60) return dias === 1 ? "1 dia" : `${dias} dias`;
  if (dias < 730) return `${Math.round(dias / 30.4)} meses`;
  return `${Math.floor(dias / 365.25)} anos`;
};

export const proximosVencimentos = (l: Aplicacao[], hoje: string, n = 3) =>
  l
    .flatMap((a) =>
      a.vence && diasAte(a.vence, hoje) >= 0
        ? [{ aplicacao: a, vence: a.vence, dias: diasAte(a.vence, hoje) }]
        : [],
    )
    .sort((a, b) => a.dias - b.dias)
    .slice(0, n);

const semAcento = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const filtrar = (
  l: Aplicacao[],
  { busca, classe }: { busca: string; classe: Classe | null },
) => {
  const q = semAcento(busca.trim());
  return l.filter(
    (a) =>
      (!classe || a.classe === classe) &&
      (!q ||
        semAcento(
          [a.nome, a.nomeOriginal, a.produto, a.taxa, a.onde]
            .filter(Boolean)
            .join(" "),
        ).includes(q)),
  );
};

/** "nenhum" = só as aplicações, numa lista corrida. */
export type Agrupamento = "nenhum" | "tipo" | "onde" | "vencimento";

const FAIXAS = [
  "Vencidas",
  "Em até 3 meses",
  "Em até 1 ano",
  "Mais de 1 ano",
  "Sem vencimento",
];

const faixaDe = (a: Aplicacao, hoje: string): string => {
  if (!a.vence) return FAIXAS[4];
  const d = diasAte(a.vence, hoje);
  if (d < 0) return FAIXAS[0];
  return d <= 90 ? FAIXAS[1] : d <= 365 ? FAIXAS[2] : FAIXAS[3];
};

/** Lista separada em grupos, maior valor antes. Sem agrupar: um grupo sem título. */
export const agrupar = (
  l: Aplicacao[],
  por: Agrupamento,
  hoje: string,
): { titulo: string; valor: number; aplicacoes: Aplicacao[] }[] => {
  const chave = (a: Aplicacao) =>
    por === "nenhum"
      ? ""
      : por === "tipo"
        ? (CLASSES.find((c) => c.id === a.classe)?.label ?? "Outros")
        : por === "onde"
          ? a.onde
          : faixaDe(a, hoje);
  const grupos = new Map<string, Aplicacao[]>();
  for (const a of l) grupos.set(chave(a), [...(grupos.get(chave(a)) ?? []), a]);
  const ordem =
    por === "tipo"
      ? CLASSES.map((c) => c.label)
      : por === "vencimento"
        ? FAIXAS
        : [...grupos.keys()].sort(
            (a, b) =>
              Number(a === LANCADO_A_MAO) - Number(b === LANCADO_A_MAO) ||
              a.localeCompare(b),
          );
  return ordem.flatMap((titulo) => {
    const aplicacoes = grupos.get(titulo);
    return aplicacoes
      ? [
          {
            titulo,
            valor: somar(aplicacoes, (a) => a.valor),
            aplicacoes: [...aplicacoes].sort((a, b) => b.valor - a.valor),
          },
        ]
      : [];
  });
};

const proximoMes = (mes: string): string => {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};

export interface MesDaEvolucao {
  mes: string;
  /** Null = nenhum registro no mês. */
  valor: number | null;
  /** Algum item não tinha registro: entrou o valor conhecido mais próximo. */
  estimado: boolean;
}

/**
 * Valor somado no fim de cada mês, do primeiro registro até hoje. Item sem
 * registro num mês em que outros têm usa o anterior mais recente ou, sem
 * anterior, o próximo (mesma regra da API no gráfico do Patrimônio). O mês
 * corrente usa os valores de hoje.
 */
export const evolucaoDosItens = (
  itens: Patrimonio[],
  historico: Map<string, { mes: string; valor: number }[]>,
  mesAtual: string,
): MesDaEvolucao[] => {
  const atual = {
    mes: mesAtual,
    valor: itens.reduce((s, i) => s + i.valorAtual, 0),
    estimado: false,
  };
  const inicio = [...historico.values()]
    .flat()
    .map((r) => r.mes)
    .sort()[0];
  if (!inicio || inicio >= mesAtual) return [atual];

  const meses: MesDaEvolucao[] = [];
  for (let mes = inicio; mes < mesAtual; mes = proximoMes(mes)) {
    let valor = 0;
    let estimado = false;
    let registros = 0;
    for (const item of itens) {
      const serie = historico.get(item.id) ?? [];
      const doMes = serie.find((r) => r.mes === mes);
      if (doMes) {
        registros++;
        valor += doMes.valor;
        continue;
      }
      const adquirido = mesAno(item.dataAquisicao)
        .split("/")
        .reverse()
        .join("-");
      if (adquirido > mes) continue;
      estimado = true;
      valor += (
        serie.filter((r) => r.mes < mes).pop() ??
        serie.find((r) => r.mes > mes) ?? { valor: item.valorAtual }
      ).valor;
    }
    meses.push({ mes, valor: registros ? valor : null, estimado });
  }
  return [...meses, atual];
};
