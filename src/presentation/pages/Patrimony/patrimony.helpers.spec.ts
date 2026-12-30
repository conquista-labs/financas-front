import { describe, expect, it } from "vitest";

import type { Patrimonio } from "@/domain/models";

import {
  emptyForm,
  novoItem,
  toRequest,
} from "./components/PatrimonyFormDialog/patrimonyForm.definitions";
import {
  comValorInformado,
  fatiasDaBarra,
  linhasDaLista,
  mostraVariacao,
  pagoDaDivida,
  pctDeVoces,
  prazo,
  resumoPorGrupo,
  rotuloPosicao,
  serieDiaria,
  serieDoHistorico,
  taxaDaPosicao,
  totaisDasPosicoes,
  trechosDaLinha,
  valorDivida,
  variacaoRegistrada,
} from "./patrimony.helpers";

const item = (over: Partial<Patrimonio>): Patrimonio =>
  ({
    id: "x",
    descricao: "x",
    tipo: "ativo",
    tipoFormatado: "Ativo",
    categoria: "imovel",
    categoriaFormatada: "Imóvel",
    valorAtual: 0,
    dataAquisicao: "2024-01-01",
    createdAt: "",
    updatedAt: "",
    ...over,
  }) as Patrimonio;

describe("linhasDaLista", () => {
  const casa = item({ id: "casa", valorAtual: 800000 });
  const finCasa = item({
    id: "fin",
    tipo: "passivo",
    categoria: "financiamento",
    valorAtual: 800000,
    saldoDevedor: 180000,
    bemId: "casa",
  });
  const lote = item({ id: "lote", valorAtual: 70000 });
  const emprestimo = item({
    id: "emp",
    tipo: "passivo",
    valorAtual: 10000,
    saldoDevedor: 9000,
  });

  it("o financiamento ligado não aparece sozinho; bens antes, dívidas soltas depois", () => {
    expect(
      linhasDaLista([emprestimo, lote, finCasa, casa]).map((r) => r.id),
    ).toEqual(["casa", "lote", "emp"]);
  });

  it("financiamento cujo bem não veio na lista aparece como dívida solta", () => {
    expect(linhasDaLista([finCasa]).map((r) => r.id)).toEqual(["fin"]);
  });

  it("a dívida é o saldo devedor, não o valor atual", () => {
    expect(valorDivida(finCasa)).toBe(180000);
    expect(valorDivida(item({ tipo: "passivo", valorAtual: 500 }))).toBe(500);
  });
});

describe("toRequest (formulário → API)", () => {
  it("passivo: valor = saldo devedor, taxa com vírgula e o bem ligado", () => {
    const body = toRequest({
      ...emptyForm,
      tipo: "passivo",
      categoria: "financiamento",
      descricao: "Financiamento da casa",
      valorAtual: "800.000,00",
      saldoDevedor: "180.000,00",
      taxaJuros: "0,99",
      dataAquisicao: "2025-06-20",
      bemId: "casa",
    });
    expect(body.valorAtual).toBe(180000);
    expect(body.saldoDevedor).toBe(180000);
    expect(body.taxaJuros).toBe(0.99);
    expect(body.bemId).toBe("casa");
  });

  it('passivo sem bem manda "" (desliga); ativo nem manda o campo', () => {
    const base = {
      ...emptyForm,
      saldoDevedor: "10,00",
      dataAquisicao: "2024-01-01",
    };
    expect(toRequest({ ...base, tipo: "passivo" }).bemId).toBe("");
    expect(
      "bemId" in toRequest({ ...base, tipo: "ativo", valorAtual: "1,00" }),
    ).toBe(false);
  });
});

describe("resumoPorGrupo (abas)", () => {
  const casa = item({ id: "casa", valorAtual: 800000 });
  const finCasa = item({
    id: "fin",
    tipo: "passivo",
    categoria: "financiamento",
    valorAtual: 180000,
    saldoDevedor: 180000,
    bemId: "casa",
  });
  const carro = item({ id: "carro", categoria: "veiculo", valorAtual: 60000 });
  const xp = item({ id: "xp", categoria: "investimento", valorAtual: 0 });
  const fgts = item({
    id: "fgts",
    categoria: "outros_ativos",
    valorAtual: 40000,
  });
  const caixinha = item({
    id: "cx",
    categoria: "disponivel",
    valorAtual: 1000,
  });

  it("separa por grupo; o financiamento entra no grupo do bem e desconta o líquido", () => {
    const grupos = resumoPorGrupo([finCasa, casa, carro, xp, fgts, caixinha]);
    expect(grupos.map((g) => g.grupo)).toEqual([
      "imoveis",
      "reservas",
      "veiculos",
    ]);
    expect(grupos[0]).toMatchObject({
      valor: 800000,
      divida: 180000,
      liquido: 620000,
    });
    expect(grupos[0].linhas.map((r) => r.id)).toEqual(["casa"]);
    expect(grupos[1].linhas.map((r) => r.id)).toEqual(["fgts", "cx", "xp"]);
    expect(grupos[1].liquido).toBe(41000);
  });

  it("a barra de composição só leva grupos com saldo positivo", () => {
    const emp = item({
      id: "emp",
      tipo: "passivo",
      categoria: "emprestimo",
      saldoDevedor: 9000,
    });
    const fatias = fatiasDaBarra(resumoPorGrupo([finCasa, casa, fgts, emp]));
    expect(fatias.map((f) => f.grupo)).toEqual(["imoveis", "reservas"]);
    expect(fatias[0].valor).toBe(620000);
  });

  it("dívida solta tem grupo próprio, e grupo vazio não aparece", () => {
    const emp = item({
      id: "emp",
      tipo: "passivo",
      categoria: "emprestimo",
      saldoDevedor: 9000,
    });
    const grupos = resumoPorGrupo([emp]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0]).toMatchObject({
      grupo: "dividas",
      valor: 0,
      divida: 9000,
      liquido: -9000,
    });
  });

  it("financiamento de veículo vai para Veículos", () => {
    const finCarro = item({
      id: "fc",
      tipo: "passivo",
      saldoDevedor: 20000,
      bemId: "carro",
    });
    const [veiculos] = resumoPorGrupo([carro, finCarro]);
    expect(veiculos).toMatchObject({
      grupo: "veiculos",
      divida: 20000,
      liquido: 40000,
    });
  });
});

describe("novoItem (criar a partir da aba)", () => {
  it("vem na categoria da aba, com o tipo certo", () => {
    expect(novoItem("veiculo")).toMatchObject({
      categoria: "veiculo",
      tipo: "ativo",
    });
    expect(novoItem("divida")).toMatchObject({
      categoria: "divida",
      tipo: "passivo",
    });
    expect(novoItem("")).toBe(emptyForm);
  });
});

describe('mostraVariacao ("desde a compra")', () => {
  it("mostra quando valorizou ou desvalorizou", () => {
    expect(
      mostraVariacao(item({ valorAtual: 80000, valorInicial: 55000 })),
    ).toBe(true);
    expect(
      mostraVariacao(item({ valorAtual: 67174, valorInicial: 71800 })),
    ).toBe(true);
  });

  it("esconde sem diferença, zerado (vendido), sem valor de compra ou pela corretora", () => {
    expect(
      mostraVariacao(item({ valorAtual: 72000, valorInicial: 72000 })),
    ).toBe(false);
    expect(mostraVariacao(item({ valorAtual: 0, valorInicial: 71800 }))).toBe(
      false,
    );
    expect(mostraVariacao(item({ valorAtual: 1000 }))).toBe(false);
    expect(
      mostraVariacao(
        item({ valorAtual: 100, valorInicial: 50, pluggyItemId: "x" }),
      ),
    ).toBe(false);
  });
});

describe("detalhes do investimento", () => {
  it("rotuloPosicao: subtipo, senão o tipo, senão Outro", () => {
    expect(rotuloPosicao({ tipo: "FIXED_INCOME", subtipo: "TREASURY" })).toBe(
      "Tesouro Direto",
    );
    expect(rotuloPosicao({ tipo: "MUTUAL_FUND", subtipo: null })).toBe("Fundo");
    expect(rotuloPosicao({ tipo: "XYZ" })).toBe("Outro");
  });

  it("taxaDaPosicao: % do CDI, IPCA + pré, só pré, nada", () => {
    expect(taxaDaPosicao({ taxa: 110, indexador: "cdi" })).toBe("110% do CDI");
    expect(taxaDaPosicao({ taxa: 0.1, indexador: "SELIC" })).toBe(
      "SELIC + 0,1%",
    );
    expect(taxaDaPosicao({ indexador: "IPCA", taxaPrefixada: 6.2 })).toBe(
      "IPCA + 6,2% a.a.",
    );
    expect(taxaDaPosicao({ taxaPrefixada: 12.5 })).toBe("12,5% a.a.");
    expect(taxaDaPosicao({})).toBeNull();
  });

  const base = { id: "1", nome: "x", tipo: "FIXED_INCOME", saldo: 0 };

  it("comValorInformado: só cobre a falta do valor da corretora", () => {
    const p = { ...base, saldo: 3000, valorInformado: 2800 };
    expect(comValorInformado(p)).toMatchObject({
      valorAplicado: 2800,
      rendimento: 200,
    });
    const daCorretora = { ...p, valorAplicado: 2900, rendimento: 100 };
    expect(comValorInformado(daCorretora)).toBe(daCorretora);
    expect(comValorInformado(base)).toBe(base);
  });

  it("totaisDasPosicoes: soma só quem informa; null se ninguém", () => {
    expect(
      totaisDasPosicoes([
        { ...base, valorAplicado: 1000, rendimento: 120 },
        { ...base, valorAplicado: 500, rendimento: null },
      ]),
    ).toEqual({ aplicado: 1500, rendimento: 120 });
    expect(totaisDasPosicoes([base])).toEqual({
      aplicado: null,
      rendimento: null,
    });
  });

  it("serieDoHistorico: ordena do mais antigo e converte o valor", () => {
    expect(
      serieDoHistorico([
        { mesReferencia: "2026-11", valor: "1200.50" },
        { mesReferencia: "2026-10", valor: 1000 },
      ]),
    ).toEqual([
      { mes: "2026-10", valor: 1000 },
      { mes: "2026-11", valor: 1200.5 },
    ]);
  });

  it("serieDiaria: ordena do dia mais antigo, corta a hora e descarta lixo", () => {
    expect(
      serieDiaria([
        { data: "2026-11-26T00:00:00.000Z", valor: "2026.28" },
        { data: "2026-11-25T00:00:00.000Z", valor: 2025.9 },
        { data: "2026-11-24T00:00:00.000Z", valor: "abc" },
      ]),
    ).toEqual([
      { dia: "2026-11-25", valor: 2025.9 },
      { dia: "2026-11-26", valor: 2026.28 },
    ]);
  });

  it("pctDeVoces: parte do bem que já é de vocês, presa entre 0 e 100", () => {
    expect(pctDeVoces(800_000, 180_000)).toBeCloseTo(77.5);
    expect(pctDeVoces(100, 150)).toBe(0);
    expect(pctDeVoces(0, 10)).toBe(0);
  });

  it("pagoDaDivida: original - saldo devedor; sem original, null", () => {
    expect(
      pagoDaDivida(
        item({
          tipo: "passivo",
          valorInicial: 400_000,
          saldoDevedor: 268_624.4,
        }),
      ),
    ).toEqual({
      valor: expect.closeTo(131_375.6, 2),
      pct: expect.closeTo(32.84, 2),
    });
    expect(
      pagoDaDivida(item({ tipo: "passivo", saldoDevedor: 1000 })),
    ).toBeNull();
  });

  it("prazo: anos e meses que faltam", () => {
    expect(prazo(38)).toBe("faltam 3 anos e 2 meses");
    expect(prazo(12)).toBe("faltam 1 ano");
    expect(prazo(1)).toBe("falta 1 mês");
    expect(prazo(0)).toBe("vencido");
    expect(prazo(undefined)).toBeNull();
  });
});

describe("meses estimados", () => {
  const p = (mes: string, liquido: number, estimado = false) => ({
    mes,
    liquido,
    ativos: liquido,
    passivos: 0,
    estimado,
  });

  it("a variação só compara meses registrados", () => {
    expect(
      variacaoRegistrada([
        p("out/26", 900, true),
        p("nov/26", 100),
        p("dez/26", 130),
      ]),
    ).toEqual({ valor: 30, desde: "nov/26", periodoTodo: false });
    expect(
      variacaoRegistrada([p("nov/26", 900, true), p("dez/26", 130)]),
    ).toBeNull();
    expect(variacaoRegistrada([])).toBeNull();
  });

  it("traceja o que toca um mês estimado ou pula um mês vazio", () => {
    const real = { estimado: false };
    expect(
      trechosDaLinha([{ estimado: true }, real, real, null, real]),
    ).toEqual([
      { de: 0, ate: 1, tracejado: true },
      { de: 1, ate: 2, tracejado: false },
      { de: 2, ate: 4, tracejado: true },
    ]);
  });
});
