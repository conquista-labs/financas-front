import type { CompraParcelada } from "@/domain/models";

import {
  abaDe,
  agruparAtivas,
  agruparDoMes,
  contarAtivas,
  filtrarCompras,
  frasePrincipal,
  kpisParcelados,
  mesesAte,
  nomeCurtoMeio,
  numeroNoMes,
  porMeioEsteMes,
  projecaoMensal,
  quadroDeParcelas,
  renovacoes,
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
  meioPagamento: {
    id: "nu",
    nome: "Nubank - Cartão de Crédito",
    tipo: "credito",
  },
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
  meioPagamento: { id: "itau", nome: "Cartão Itaú", tipo: "credito" },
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

const financ = (o: Partial<CompraParcelada>) =>
  compra({
    descricao: "Financiamento BH",
    meioPagamento: { id: "deb", nome: "Débito Automático", tipo: "debito" },
    valorParcela: 2000,
    ...o,
  });
// Termina em nov e renova em dez por 12x.
const finAntigo = financ({
  grupoId: "fin1",
  totalParcelas: 4,
  parcelaAtual: 4,
  parcelasRestantes: 1,
  valorRestante: 2000,
  primeiraData: "2026-08-10",
  ultimaData: "2026-11-10",
});
const finNovo = financ({
  grupoId: "fin2",
  descricao: "financiamento bh ",
  totalParcelas: 12,
  parcelaAtual: 0,
  parcelasRestantes: 12,
  valorRestante: 24000,
  primeiraData: "2026-12-10",
  ultimaData: "2027-11-10",
});

describe("abas e filtros", () => {
  it("abaDe: cartão pelo tipo do meio; sem tipo, pelo nome; receita à parte", () => {
    expect(abaDe(tv)).toBe("cartao");
    expect(abaDe(finAntigo)).toBe("contas");
    expect(abaDe(venda)).toBe("receitas");
    expect(
      abaDe(
        compra({ meioPagamento: { id: "x", nome: "XP - Cartão de Crédito" } }),
      ),
    ).toBe("cartao");
    expect(abaDe(compra({ meioPagamento: { id: "p", nome: "Pix" } }))).toBe(
      "contas",
    );
  });

  it("filtrarCompras por aba, meio e busca sem acento", () => {
    const todas = [tv, mala, venda, finAntigo];
    const base = { meioId: "", busca: "" };
    expect(
      filtrarCompras(todas, { ...base, aba: "cartao" }).map((c) => c.grupoId),
    ).toEqual(["g", "mala"]);
    expect(
      filtrarCompras(todas, { ...base, aba: "contas" }).map((c) => c.grupoId),
    ).toEqual(["fin1"]);
    expect(
      filtrarCompras(todas, { aba: "cartao", meioId: "itau", busca: "" }),
    ).toEqual([mala]);
    expect(
      filtrarCompras(todas, { aba: "cartao", meioId: "", busca: "eletronicos" })
        .length,
    ).toBe(2);
  });

  it("nomeCurtoMeio tira o 'cartão de crédito'", () => {
    expect(nomeCurtoMeio("Nubank - Cartão de Crédito")).toBe("Nubank");
    expect(nomeCurtoMeio("Cartão Itaú")).toBe("Itaú");
    expect(nomeCurtoMeio("Débito Automático")).toBe("Débito Automático");
  });
});

describe("renovações", () => {
  it("acha a conta que termina e volta no mês seguinte (mesma descrição e meio)", () => {
    const r = renovacoes([finAntigo, finNovo, tv]);
    expect([...r.entries()].map(([k, v]) => [k, v.grupoId])).toEqual([
      ["fin1", "fin2"],
    ]);
  });

  it("não conta renovação como 'acaba' e mostra uma linha só", () => {
    const ativas = [finAntigo, finNovo, mala];
    expect(terminamNoMes(ativas, 0, HOJE)).toEqual([mala]);
    const grupos = agruparAtivas(ativas, "fim", HOJE);
    expect(
      grupos.map((g) => [g.titulo, g.compras.map((c) => c.grupoId)]),
    ).toEqual([
      ["Terminam este mês", ["mala"]],
      ["Mais de 6 meses", ["fin1"]],
    ]);
    expect(resumoFim(finAntigo, HOJE, finNovo)).toBe(
      "renova em dez/2026 · 12x",
    );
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
      proximoMes: 400,
      qtdAtivas: 3,
      faltaPagar: 2466.5,
      terminamEsteMes: 1,
      ultimaData: "2027-05-05",
    });
  });

  it("frasePrincipal resume o mês e o que muda no próximo", () => {
    const k = kpisParcelados([tv, mala], HOJE);
    expect(frasePrincipal(k, "cartao", HOJE)).toBe(
      "Este mês você paga R$ 366,50 no cartão, em 2 compras. Em dez cai para R$ 300,00, porque 1 acaba agora.",
    );
    const sobe = kpisParcelados([tv, mala, nova], HOJE);
    expect(frasePrincipal(sobe, "cartao", HOJE)).toContain(
      "Em dez sobe para R$ 400,00",
    );
    expect(
      frasePrincipal(kpisParcelados([finAntigo], HOJE), "contas", HOJE),
    ).toContain("em contas parceladas, em 1 conta.");
    expect(frasePrincipal(kpisParcelados([], HOJE), "contas", HOJE)).toBe(
      "Nada parcelado em andamento aqui.",
    );
  });

  it("porMeioEsteMes só conta quem tem parcela neste mês", () => {
    expect(porMeioEsteMes([tv, mala, nova], HOJE)).toEqual([
      { id: "nu", nome: "Nubank - Cartão de Crédito", valor: 300 },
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
    expect(resumoFim(tv, HOJE)).toBe("acaba em mai/2027 · faltam 6");
    expect(resumoFim(mala, HOJE)).toBe("acaba agora");
    expect(resumoFim(nova, HOJE)).toBe("começa em dez/2026 · 3x");
    expect(
      resumoFim(
        compra({ ultimaData: "2026-12-05", parcelasRestantes: 2 }),
        HOJE,
      ),
    ).toBe("acaba em dez/2026 · falta 1");
  });

  describe("contarAtivas", () => {
    it("conta a renovação como uma linha só e ignora quitadas", () => {
      expect(
        contarAtivas([
          finAntigo,
          finNovo,
          tv,
          compra({ grupoId: "q", situacao: "quitada" }),
        ]),
      ).toBe(2);
    });
  });

  describe("lista do mês escolhido", () => {
    it("numeroNoMes diz qual parcela cai no mês k", () => {
      expect(numeroNoMes(tv, 0, HOJE)).toBe(4);
      expect(numeroNoMes(tv, 6, HOJE)).toBe(10);
      expect(numeroNoMes(tv, 7, HOJE)).toBe(0);
      expect(numeroNoMes(nova, 1, HOJE)).toBe(1);
    });

    it("agruparDoMes traz só quem tem parcela no mês, separando as que acabam nele", () => {
      // fev/2027 (k = 3): TV continua; o Sofá (nova) tem a última; a mala já acabou.
      const g = agruparDoMes([tv, mala, nova], 3, HOJE);
      expect(
        g.map((x) => [x.titulo, x.compras.map((c) => c.grupoId), x.somaMensal]),
      ).toEqual([
        ["Última parcela em fev/2027", ["nova"], 100],
        ["Continuam depois de fev/2027", ["g"], 300],
      ]);
      expect(agruparDoMes([mala], 2, HOJE)).toEqual([]);
    });

    it("no mês da renovação mostra a continuação, não a que já acabou", () => {
      const g = agruparDoMes([finAntigo, finNovo], 1, HOJE);
      expect(g.flatMap((x) => x.compras.map((c) => c.grupoId))).toEqual([
        "fin2",
      ]);
    });
  });
});
