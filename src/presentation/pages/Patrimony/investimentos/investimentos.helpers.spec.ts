import { describe, expect, it } from "vitest";

import type { Patrimonio } from "@/domain/models";

import {
  agrupar,
  aplicacoesDe,
  diasAte,
  divisaoPorClasse,
  evolucaoDosItens,
  faltaTexto,
  filtrar,
  itensDeInvestimento,
  nomeCurto,
  proximosVencimentos,
  totaisDasAplicacoes,
} from "./investimentos.helpers";

const HOJE = "2026-12-30";

const item = (over: Partial<Patrimonio>): Patrimonio =>
  ({
    id: "x",
    descricao: "x",
    tipo: "ativo",
    categoria: "disponivel",
    categoriaFormatada: "Disponível",
    valorAtual: 0,
    dataAquisicao: "2024-01-01",
    ...over,
  }) as Patrimonio;

const corretora = item({
  id: "xp",
  descricao: "Investimentos XP",
  categoria: "investimento",
  pluggyItemId: "conexao",
  valorAtual: 6000,
  posicoes: [
    {
      id: "selic",
      nome: "LFT",
      tipo: "FIXED_INCOME",
      subtipo: "TREASURY",
      saldo: 1100,
      valorAplicado: 1000,
      taxa: 0.1,
      indexador: "SELIC",
      dataVencimento: "2029-03-01",
    },
    {
      id: "cdb",
      nome: "CDB - BANCO INTER S.A.",
      tipo: "FIXED_INCOME",
      subtipo: "CDB",
      saldo: 1900,
      valorAplicado: 2000,
      rendimento: -90,
      dataVencimento: "2027-01-15",
    },
    { id: "fundo", nome: "Riza FIF RF", tipo: "MUTUAL_FUND", saldo: 3000 },
  ],
});
const cofre = item({ id: "cofre", descricao: "Cofrinho", valorAtual: 4000 });
const casa = item({ id: "casa", categoria: "imovel", valorAtual: 800000 });
const lista = aplicacoesDe(itensDeInvestimento([corretora, cofre, casa]));

describe("aplicacoesDe", () => {
  it("abre a conexão nas posições e deixa imóvel de fora", () => {
    expect(lista.map((a) => [a.id, a.nome, a.classe])).toEqual([
      ["selic", "Tesouro Selic 2029", "rf"],
      ["cdb", "CDB Banco Inter 2027", "rf"],
      ["fundo", "Riza", "fundos"],
      ["cofre", "Cofrinho", "reservas"],
    ]);
  });

  it("rendeu: o informado pela corretora; senão, vale hoje menos colocado", () => {
    expect(lista.map((a) => a.rendeu)).toEqual([100, -90, null, null]);
  });

  it("valor informado à mão cobre a falta do da corretora, sem passar na frente", () => {
    const informado = {
      valorInformado: 2900,
      valorInformadoEm: "2026-12-30T12:00:00Z",
    };
    const [selic, , fundo] = aplicacoesDe([
      {
        ...corretora,
        posicoes: corretora.posicoes?.map((p) => ({ ...p, ...informado })),
      },
    ]);
    expect(fundo).toMatchObject({
      aplicado: 2900,
      rendeu: 100,
      informarEm: "posicao",
      informadoEm: informado.valorInformadoEm,
    });
    expect(selic).toMatchObject({
      aplicado: 1000,
      informarEm: null,
      informadoEm: null,
    });
    expect(lista.map((a) => a.informarEm)).toEqual([
      null,
      null,
      "posicao",
      "item",
    ]);
  });

  it("SELIC com taxa pequena é acréscimo", () => {
    expect(lista[0].taxa).toBe("SELIC + 0,1%");
  });

  it("zerado não é aplicação; corretora sem posição vira uma linha", () => {
    expect(aplicacoesDe([item({ valorAtual: 0 })])).toEqual([]);
    expect(aplicacoesDe([{ ...corretora, posicoes: [] }])[0]).toMatchObject({
      id: "xp",
      manual: false,
      aplicado: null,
    });
  });
});

describe("nomeCurto", () => {
  const nome = (n: string, tipo = "FIXED_INCOME", dataVencimento?: string) =>
    nomeCurto({ nome: n, tipo, dataVencimento });
  it("traduz os títulos do Tesouro", () => {
    expect(nome("NTN-B PRINC", undefined, "2035-05-15")).toBe(
      "Tesouro IPCA+ 2035",
    );
    expect(nome("NTN-B", undefined, "2035-05-15")).toBe(
      "Tesouro IPCA+ com juros 2035",
    );
    expect(nome("Tesouro Prefixado 2029", undefined, "2029-01-01")).toBe(
      "Tesouro Prefixado 2029",
    );
  });
  it("tira a razão social das financeiras", () => {
    const vence = "2027-12-23";
    expect(
      nome(
        "CDB - CLOUDWALK FINANCEIRA S.A. CREDITO, FINANCIAMENTO E INVESTIMENTO",
        undefined,
        vence,
      ),
    ).toBe("CDB Cloudwalk 2027");
    expect(nome("CDB - OMNI S/A CREDITO FINANCIAMENTO E INVESTIMENTO")).toBe(
      "CDB Omni",
    );
    expect(nome("CDB - FINANCEIRA ALFA S.A.")).toBe("CDB Financeira Alfa");
    expect(nome("LCI - CAIXA ECONOMICA FEDERAL")).toBe(
      "LCI Caixa Economica Federal",
    );
    expect(nome("LCA - COOPERATIVA DE CREDITO X")).toBe(
      "LCA Cooperativa de Credito X",
    );
  });
  it("não reconhecido fica como veio", () => {
    expect(nome("PETR4", "EQUITY")).toBe("PETR4");
    expect(nome("FI Alguma Coisa", "MUTUAL_FUND")).toBe("FI Alguma Coisa");
  });
});

describe("totais e divisão", () => {
  it("sem o valor colocado fica fora do rendimento, não do total", () => {
    const t = totaisDasAplicacoes(lista);
    expect(t).toMatchObject({ total: 10000, colocado: 3000, rendeu: 10 });
    expect(t.faltam.map((a) => a.id)).toEqual(["fundo", "cofre"]);
    expect(totaisDasAplicacoes([lista[2]])).toMatchObject({
      colocado: null,
      rendeu: null,
      pct: null,
    });
  });
  it("divide por classe, sem as vazias", () => {
    expect(divisaoPorClasse(lista).map((c) => [c.id, c.pct])).toEqual([
      ["rf", 30],
      ["fundos", 30],
      ["reservas", 40],
    ]);
  });
});

describe("lista", () => {
  it("busca sem acento, inclusive pelo nome da corretora", () => {
    const ids = (busca: string) =>
      filtrar(lista, { busca, classe: null }).map((a) => a.id);
    expect(ids("lft")).toEqual(["selic"]);
    expect(ids("lancado a mao")).toEqual(["cofre"]);
    expect(filtrar(lista, { busca: "", classe: "rf" })).toHaveLength(2);
  });
  it("sem agrupar: uma lista só, maior valor antes", () => {
    const [grupo, ...resto] = agrupar(lista, "nenhum", HOJE);
    expect(resto).toEqual([]);
    expect(grupo.titulo).toBe("");
    expect(grupo.aplicacoes.map((a) => a.valor)).toEqual([
      4000, 3000, 1900, 1100,
    ]);
    expect(agrupar([], "nenhum", HOJE)).toEqual([]);
  });
  it("agrupa por vencimento e por lugar", () => {
    const titulos = (por: "onde" | "vencimento") =>
      agrupar(lista, por, HOJE).map((g) => [g.titulo, g.aplicacoes.length]);
    expect(titulos("vencimento")).toEqual([
      ["Em até 3 meses", 1],
      ["Mais de 1 ano", 1],
      ["Sem vencimento", 2],
    ]);
    expect(titulos("onde")).toEqual([
      ["Investimentos XP", 3],
      ["Lançado à mão", 1],
    ]);
  });
  it("vencimentos: o mais próximo antes, sem os vencidos", () => {
    expect(proximosVencimentos(lista, HOJE).map((v) => v.aplicacao.id)).toEqual(
      ["cdb", "selic"],
    );
    expect(proximosVencimentos(lista, "2028-01-01")).toHaveLength(1);
    expect(diasAte("2027-01-15", HOJE)).toBe(16);
    expect([0, 1, 90, 800].map(faltaTexto)).toEqual([
      "hoje",
      "1 dia",
      "3 meses",
      "2 anos",
    ]);
  });
});

describe("evolucaoDosItens", () => {
  const h = (xp: [string, number][], cf: [string, number][]) =>
    new Map(
      Object.entries({ xp, cofre: cf }).map(([id, l]) => [
        id,
        l.map(([mes, valor]) => ({ mes, valor })),
      ]),
    );
  const itens = [corretora, cofre];

  it("mês parcial é estimado com o valor mais próximo, nunca zero", () => {
    expect(
      evolucaoDosItens(
        itens,
        h([["2026-11", 2000]], [["2026-12", 3900]]),
        "2026-12",
      ),
    ).toEqual([
      { mes: "2026-11", valor: 5900, estimado: true },
      { mes: "2026-12", valor: 10000, estimado: false },
    ]);
  });

  it("mês sem nenhum registro fica sem valor; vira o ano", () => {
    const meses = evolucaoDosItens(
      itens,
      h([["2026-11", 2000]], [["2026-11", 3000]]),
      "2027-01",
    );
    expect(meses.map((m) => [m.mes, m.valor])).toEqual([
      ["2026-11", 5000],
      ["2026-12", null],
      ["2027-01", 10000],
    ]);
  });

  it("o que foi comprado depois não entra no mês", () => {
    const novo = { ...cofre, dataAquisicao: "2026-12-10" };
    expect(
      evolucaoDosItens(
        [corretora, novo],
        h([["2026-11", 2000]], []),
        "2026-12",
      )[0],
    ).toEqual({ mes: "2026-11", valor: 2000, estimado: false });
  });
});
