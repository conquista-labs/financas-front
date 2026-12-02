import type { CompraParcelada } from "@/domain/models";

import {
  agruparAtivas,
  filtrarCompras,
  kpisParcelados,
  mesesAte,
  porMeioEsteMes,
  projecaoMensal,
  quadroDeParcelas,
  resumoFim,
  rotuloMes,
  terminamNoMes,
} from "./parcelados.helpers";

// Hoje = 15/11/2026 (mês 0 = novembro).
const HOJE = new Date(2026, 10, 15, 12);

const compra = (o: Partial<CompraParcelada> = {}): CompraParcelada => ({
  grupoId: "g",
  descricao: "TV",
  categoria: { id: "c1", nome: "Eletrônicos", cor: null, tipo: "despesa" },
  pessoa: null,
  meioPagamento: { id: "nu", nome: "Cartão Nubank" },
  tipo: "despesa",
  valorParcela: 300,
  totalParcelas: 10,
  parcelaAtual: 4,
  parcelasRestantes: 7,
  valorTotal: 3000,
  valorPago: 900,
  valorRestante: 2100,
  primeiraData: "2026-08-05",
  ultimaData: "2027-05-05",
  situacao: "ativa",
  parcelas: [],
  ...o,
});

const tv = compra();
const mala = compra({
  grupoId: "mala",
  descricao: "Mala de viagem",
  valorParcela: 66.5,
  totalParcelas: 4,
  parcelaAtual: 4,
  parcelasRestantes: 1,
  valorRestante: 66.5,
  primeiraData: "2026-08-10",
  ultimaData: "2026-11-10",
  meioPagamento: { id: "itau", nome: "Cartão Itaú" },
});
const nova = compra({
  grupoId: "nova",
  descricao: "Sofá",
  valorParcela: 100,
  totalParcelas: 3,
  parcelaAtual: 0,
  parcelasRestantes: 3,
  valorRestante: 300,
  primeiraData: "2026-12-01",
  ultimaData: "2027-02-01",
});
const venda = compra({
  grupoId: "venda",
  descricao: "Venda do carro",
  tipo: "receita",
  categoria: { id: "c9", nome: "Vendas", cor: null, tipo: "receita" },
});

describe("datas relativas a hoje", () => {
  it("mesesAte conta meses civis, sem fuso", () => {
    expect(mesesAte("2026-11-01", HOJE)).toBe(0);
    expect(mesesAte("2026-12-31", HOJE)).toBe(1);
    expect(mesesAte("2027-05-05", HOJE)).toBe(6);
    expect(mesesAte("2026-09-30", HOJE)).toBe(-2);
  });

  it("rotuloMes põe o ano no mês atual e em janeiro", () => {
    expect(rotuloMes(0, HOJE)).toBe("nov/26");
    expect(rotuloMes(1, HOJE)).toBe("dez");
    expect(rotuloMes(2, HOJE)).toBe("jan/27");
    expect(rotuloMes(6, HOJE, true)).toBe("mai/2027");
  });
});

describe("filtrarCompras", () => {
  const todas = [tv, mala, venda, compra({ grupoId: "sem", tipo: null })];

  it("despesa inclui as sem categoria; receita só as receitas", () => {
    const base = { meioId: "", busca: "" };
    expect(
      filtrarCompras(todas, { ...base, tipo: "despesa" }).map((c) => c.grupoId),
    ).toEqual(["g", "mala", "sem"]);
    expect(
      filtrarCompras(todas, { ...base, tipo: "receita" }).map((c) => c.grupoId),
    ).toEqual(["venda"]);
  });

  it("filtra por meio e busca sem acento na descrição ou categoria", () => {
    expect(
      filtrarCompras(todas, { tipo: "despesa", meioId: "itau", busca: "" }),
    ).toEqual([mala]);
    expect(
      filtrarCompras(todas, {
        tipo: "despesa",
        meioId: "",
        busca: "eletronicos",
      }).map((c) => c.grupoId),
    ).toEqual(["g", "mala", "sem"]);
  });
});

describe("projeção e KPIs", () => {
  it("projecaoMensal soma as parcelas de cada mês e respeita quem começa depois", () => {
    const p = projecaoMensal([tv, mala, nova], HOJE, 8);
    // nov: tv + mala · dez–jan: tv + sofá · fev: tv + sofá · mar–mai: tv · jun: nada
    expect(p).toEqual([366.5, 400, 400, 400, 300, 300, 300, 0]);
  });

  it("terminamNoMes acha a última parcela no mês pedido", () => {
    expect(terminamNoMes([tv, mala, nova], 0, HOJE)).toEqual([mala]);
    expect(terminamNoMes([tv, mala, nova], 3, HOJE)).toEqual([nova]);
  });

  it("kpisParcelados", () => {
    expect(kpisParcelados([tv, mala, nova], HOJE)).toEqual({
      esteMes: 366.5,
      qtdAtivas: 3,
      faltaPagar: 2466.5,
      liberaMesQueVem: -33.5,
      terminamEsteMes: 1,
      ultimaData: "2027-05-05",
    });
  });

  it("porMeioEsteMes só conta quem tem parcela neste mês", () => {
    expect(porMeioEsteMes([tv, mala, nova], HOJE)).toEqual([
      { id: "nu", nome: "Cartão Nubank", valor: 300 },
      { id: "itau", nome: "Cartão Itaú", valor: 66.5 },
    ]);
  });
});

describe("agruparAtivas", () => {
  it("em 'fim' separa por faixa e soma só o que cai neste mês", () => {
    const g = agruparAtivas([tv, mala, nova], "fim", HOJE);
    expect(
      g.map((x) => [x.titulo, x.compras.map((c) => c.grupoId), x.somaMensal]),
    ).toEqual([
      ["Terminam este mês", ["mala"], 66.5],
      ["Próximos 3 meses", ["nova"], 0],
      ["De 4 a 6 meses", ["g"], 300],
    ]);
  });

  it("nas outras ordens devolve um grupo sem título", () => {
    const g = agruparAtivas([mala, tv], "parcela", HOJE);
    expect(g).toHaveLength(1);
    expect(g[0].titulo).toBe("");
    expect(g[0].compras.map((c) => c.grupoId)).toEqual(["g", "mala"]);
  });
});

describe("quadro e textos", () => {
  it("quadroDeParcelas marca pagas, a deste mês e as a vencer", () => {
    const q = quadroDeParcelas(tv, HOJE);
    expect(q).toHaveLength(10);
    expect(q.slice(0, 5).map((p) => [p.numero, p.mes, p.estado])).toEqual([
      [1, "ago", "paga"],
      [2, "set", "paga"],
      [3, "out", "paga"],
      [4, "nov", "doMes"],
      [5, "dez", "aVencer"],
    ]);
  });

  it("resumoFim", () => {
    expect(resumoFim(tv, HOJE)).toBe("faltam 6 · até mai/2027");
    expect(resumoFim(mala, HOJE)).toBe("última parcela");
    expect(resumoFim(nova, HOJE)).toBe("começa em dez/2026 · 3x");
    expect(
      resumoFim(
        compra({ ultimaData: "2026-12-05", parcelasRestantes: 2 }),
        HOJE,
      ),
    ).toBe("falta 1 · até dez/2026");
  });
});
