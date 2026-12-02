import { Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import type { CompraParcelada } from "@/domain/models";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/presentation/components/ui";
import { useGetParceladas } from "@/presentation/hooks/api";
import { urlRouters } from "@/presentation/router/router.definitions";

import { AgendaTabs } from "../components";
import {
  abaDe,
  type AbaParcelados,
  agruparAtivas,
  agruparDoMes,
  contarAtivas,
  filtrarCompras,
  frasePrincipal,
  kpisParcelados,
  nomeCurtoMeio,
  nomeDaAba,
  numeroNoMes,
  type OrdemParcelados,
  porMeioEsteMes,
  projecaoMensal,
  quadroDeParcelas,
  renovacoes,
  resumoFim,
  rotuloData,
  rotuloMes,
} from "./parcelados.helpers";

const MESES_GRAFICO = 12;
const ABAS: { id: AbaParcelados; label: string; curto: string }[] = [
  { id: "cartao", label: "Cartão de crédito", curto: "Cartão" },
  { id: "contas", label: "Contas parceladas", curto: "Contas" },
  { id: "receitas", label: "Recebimentos", curto: "Recebimentos" },
];
const ORDENS: { id: OrdemParcelados; label: string }[] = [
  { id: "fim", label: "termina antes" },
  { id: "parcela", label: "maior parcela" },
  { id: "restante", label: "mais a pagar" },
];

const brlCurto = (v: number) =>
  v >= 1000
    ? `${(v / 1000).toFixed(1).replace(".", ",")}k`
    : String(Math.round(v));

/**
 * Agenda · Parcelados: as compras parceladas ativas, quanto já está
 * comprometido em cada um dos próximos meses e quando cada compra acaba.
 * A posição de cada compra (4/10, faltam 6…) vem pronta da API.
 */
const Parcelados = () => {
  const hoje = useMemo(() => new Date(), []);
  const { data, isLoading, isError } = useGetParceladas();
  const [aba, setAba] = useState<AbaParcelados>("cartao");
  const [meioId, setMeioId] = useState("");
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<OrdemParcelados>("fim");
  const [selId, setSelId] = useState<string>();
  const [mesSel, setMesSel] = useState<number | null>(null);
  const [verQuitadas, setVerQuitadas] = useState(false);

  const todas = useMemo(() => data?.data ?? [], [data]);
  const daAba = useMemo(
    () => filtrarCompras(todas, { aba, meioId: "", busca: "" }),
    [todas, aba],
  );
  const ativasDaAba = useMemo(
    () => daAba.filter((c) => c.situacao === "ativa"),
    [daAba],
  );
  const quitadas = daAba.filter((c) => c.situacao === "quitada");
  const renov = useMemo(() => renovacoes(ativasDaAba), [ativasDaAba]);
  const filtradas = filtrarCompras(ativasDaAba, { aba, meioId, busca });

  const kpis = kpisParcelados(ativasDaAba, hoje);
  const projecao = projecaoMensal(ativasDaAba, hoje, MESES_GRAFICO);
  // Mês escolhido no gráfico: a lista passa a ser a das parcelas daquele mês.
  const grupos =
    mesSel !== null
      ? agruparDoMes(filtradas, mesSel, hoje)
      : agruparAtivas(filtradas, ordem, hoje, renov);
  const listaRef = useRef<HTMLElement>(null);
  const escolherMes = (k: number | null) => {
    setMesSel(k);
    setSelId(undefined);
    if (k !== null)
      listaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const porMeio = porMeioEsteMes(ativasDaAba, hoje);
  const meios = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; n: number }>();
    for (const c of ativasDaAba) {
      if (!c.meioPagamento) continue;
      const atual = m.get(c.meioPagamento.id) ?? {
        id: c.meioPagamento.id,
        nome: nomeCurtoMeio(c.meioPagamento.nome),
        n: 0,
      };
      atual.n += 1;
      m.set(c.meioPagamento.id, atual);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [ativasDaAba]);
  const porAba = (id: AbaParcelados) =>
    contarAtivas(todas.filter((c) => abaDe(c) === id));
  const abas = ABAS.filter(
    (a) => a.id !== "receitas" || porAba("receitas") > 0,
  );

  const visiveis = grupos.flatMap((g) => g.compras);
  const sel = visiveis.find((c) => c.grupoId === selId) ?? visiveis[0];
  const receitas = aba === "receitas";
  const mesQueVem = rotuloMes(1, hoje, true).split("/")[0];

  const trocarAba = (id: AbaParcelados) => {
    setAba(id);
    setMeioId("");
    setSelId(undefined);
    setMesSel(null);
    setVerQuitadas(false);
  };

  return (
    <div className="flex animate-om-fade flex-col gap-4 pb-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[26px] font-bold -tracking-[0.03em] text-fg sm:text-[30px]">
          Agenda
        </h1>
        <AgendaTabs />
      </header>

      <div
        role="tablist"
        aria-label="O que mostrar"
        className="flex w-fit max-w-full flex-wrap gap-1 rounded-[14px] border border-line bg-card p-1"
      >
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => trocarAba(a.id)}
            className={cn(
              "flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13.5px] font-semibold transition-colors sm:px-[14px]",
              aba === a.id ? "bg-fg text-card" : "text-fg2 hover:text-fg",
            )}
          >
            <span className="sm:hidden">{a.curto}</span>
            <span className="hidden sm:inline">{a.label}</span>
            <span
              className={cn(
                "rounded-full px-[7px] text-[11.5px] font-bold",
                aba === a.id ? "bg-card/20" : "bg-track",
              )}
            >
              {porAba(a.id)}
            </span>
          </button>
        ))}
      </div>

      {isError && (
        <p className="rounded-[16px] border border-line bg-card p-4 text-sm text-danger">
          Não deu para carregar as compras parceladas. Tente de novo em
          instantes.
        </p>
      )}

      {/* Resumo em uma frase + 3 números */}
      {isLoading ? (
        <Skeleton className="h-[150px] rounded-[22px]" />
      ) : (
        <section className="rounded-[22px] border border-line bg-card p-5">
          <p className="max-w-[760px] font-display text-[19px] font-bold leading-snug text-fg sm:text-[22px]">
            {frasePrincipal(kpis, aba, hoje)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            <Kpi
              label="Este mês"
              value={formatCurrency(kpis.esteMes)}
              sub={`${kpis.qtdAtivas} ${nomeDaAba(aba, kpis.qtdAtivas)}`}
            />
            <Kpi
              label={`Em ${mesQueVem}`}
              value={formatCurrency(kpis.proximoMes)}
              color={
                !receitas && kpis.proximoMes < kpis.esteMes
                  ? "text-success"
                  : "text-fg"
              }
              sub={
                kpis.terminamEsteMes
                  ? `${kpis.terminamEsteMes} acaba${kpis.terminamEsteMes === 1 ? "" : "m"} agora`
                  : "nada acaba agora"
              }
            />
            <Kpi
              className="col-span-2 sm:col-span-1"
              label={receitas ? "Ainda vai entrar" : "Falta pagar no total"}
              value={formatCurrency(kpis.faltaPagar)}
              sub={
                kpis.ultimaData
                  ? `a última parcela é em ${rotuloData(kpis.ultimaData)}`
                  : undefined
              }
            />
          </div>
        </section>
      )}

      {/* Gráfico dos próximos meses */}
      <section className="rounded-[22px] border border-line bg-card p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-fg">
              Quanto já está comprometido em cada mês
            </h2>
            <p className="text-[13px] text-fg2">
              Cada barra é o que cai naquele mês. Toque num mês para ver a lista
              dele aqui embaixo.
            </p>
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-[150px] rounded-[14px]" />
        ) : (
          <GraficoMeses
            valores={projecao}
            hoje={hoje}
            selecionado={mesSel}
            onSelect={(k) => escolherMes(mesSel === k ? null : k)}
          />
        )}
      </section>

      <div className="flex flex-wrap items-start gap-4">
        {/* Lista */}
        <section
          ref={listaRef}
          aria-label="Compras parceladas"
          className="min-w-0 flex-[1.6_1_520px] scroll-mt-4 overflow-hidden rounded-[22px] border border-line bg-card"
        >
          {mesSel !== null && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-primary-soft px-4 py-3">
              <p className="text-[13.5px] text-fg">
                <strong className="font-semibold">
                  {rotuloMes(mesSel, hoje, true)}:
                </strong>{" "}
                {formatCurrency(projecao[mesSel] ?? 0)} em {visiveis.length}{" "}
                {nomeDaAba(aba, visiveis.length)}
              </p>
              <button
                type="button"
                onClick={() => escolherMes(null)}
                className="flex h-8 items-center gap-1 rounded-full border border-line bg-card px-3 text-[12.5px] font-semibold text-fg"
              >
                <X className="size-[14px]" strokeWidth={2.2} />
                Ver todas
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-[14px]">
            <label className="flex h-[38px] min-w-[180px] flex-1 items-center gap-2 rounded-[12px] border border-line bg-bg px-3 text-muted">
              <Search className="size-[15px] shrink-0" strokeWidth={2} />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar compra"
                aria-label="Buscar compra"
                className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-fg outline-none placeholder:text-muted"
              />
            </label>
            <Chip on={!meioId} n={kpis.qtdAtivas} onClick={() => setMeioId("")}>
              Todos
            </Chip>
            {meios.map((m) => (
              <Chip
                key={m.id}
                on={meioId === m.id}
                n={m.n}
                onClick={() => setMeioId(meioId === m.id ? "" : m.id)}
              >
                {m.nome}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-[10px] text-[12.5px] text-fg2">
            <span>
              {visiveis.length} {nomeDaAba(aba, visiveis.length)}
            </span>
            <span
              className={cn(
                "flex items-center gap-1",
                mesSel !== null && "hidden",
              )}
            >
              Ordenar:
              {ORDENS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={ordem === o.id}
                  onClick={() => setOrdem(o.id)}
                  className={cn(
                    "h-7 rounded-[8px] px-[9px] text-xs font-semibold",
                    ordem === o.id
                      ? "bg-primary-soft text-primary-strong dark:text-[#B3A9FF]"
                      : "text-fg2 hover:text-fg",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </span>
          </div>

          <div className="max-h-[620px] overflow-y-auto">
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="m-4 h-[58px] rounded-[12px]" />
              ))}
            {grupos.map((g) => (
              <div key={g.titulo || "todas"}>
                {g.titulo && (
                  <div className="sticky top-0 z-[1] flex justify-between border-b border-line bg-card2 px-4 py-2 text-[11.5px] font-bold uppercase tracking-[0.04em] text-fg2">
                    <span>{g.titulo}</span>
                    <span className="normal-case tracking-normal">
                      {g.somaMensal
                        ? `somam ${formatCurrency(g.somaMensal)} ${mesSel !== null ? "no mês" : "este mês"}`
                        : "começam depois"}
                    </span>
                  </div>
                )}
                {g.compras.map((c) => (
                  <LinhaCompra
                    key={c.grupoId}
                    compra={c}
                    hoje={hoje}
                    renovacao={renov.get(c.grupoId)}
                    noMes={
                      mesSel !== null
                        ? {
                            k: mesSel,
                            numero: numeroNoMes(c, mesSel, hoje),
                          }
                        : undefined
                    }
                    ativa={c.grupoId === sel?.grupoId}
                    onClick={() => setSelId(c.grupoId)}
                  />
                ))}
              </div>
            ))}
            {!isLoading && visiveis.length === 0 && (
              <p className="px-4 py-9 text-center text-[13.5px] text-fg2">
                {mesSel !== null && filtradas.length
                  ? "Nada cai nesse mês."
                  : ativasDaAba.length
                    ? "Nada com esse filtro."
                    : "Nada parcelado em andamento aqui."}
              </p>
            )}
          </div>

          {quitadas.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setVerQuitadas(!verQuitadas)}
                className="h-[46px] w-full border-t border-line bg-card2 text-[13px] font-semibold text-primary-strong dark:text-[#B3A9FF]"
              >
                {verQuitadas
                  ? "Esconder quitadas"
                  : `Ver quitadas nos últimos 6 meses (${quitadas.length})`}
              </button>
              {verQuitadas &&
                quitadas.map((q) => (
                  <div
                    key={q.grupoId}
                    className="flex items-center gap-[10px] border-t border-line px-4 py-[10px] text-[13.5px]"
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success/15 text-[11px] font-bold text-success">
                      ✓
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      <strong className="font-semibold text-fg">
                        {q.descricao}
                      </strong>{" "}
                      <span className="text-fg2">
                        ·{" "}
                        {q.meioPagamento
                          ? nomeCurtoMeio(q.meioPagamento.nome)
                          : "Sem meio"}{" "}
                        · {q.totalParcelas}x · terminou em{" "}
                        {rotuloData(q.ultimaData)}
                      </span>
                    </span>
                    <span className="font-display font-bold text-fg2">
                      {formatCurrency(q.valorTotal)}
                    </span>
                  </div>
                ))}
            </>
          )}
        </section>

        {/* Detalhe + por meio */}
        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-4">
          {sel && (
            <DetalheCompra
              compra={sel}
              hoje={hoje}
              renovacao={renov.get(sel.grupoId)}
            />
          )}
          {porMeio.length > 0 && (
            <section className="rounded-[22px] border border-line bg-card p-[18px]">
              <h2 className="mb-[10px] font-display text-base font-bold text-fg">
                Por meio de pagamento
              </h2>
              {porMeio.map((m) => (
                <div
                  key={m.id}
                  className="grid grid-cols-[110px_1fr_96px] items-center gap-2 py-[6px] text-[13px]"
                >
                  <span className="truncate font-semibold text-fg">
                    {nomeCurtoMeio(m.nome)}
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-track">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.round((m.valor / porMeio[0].valor) * 100)}%`,
                      }}
                    />
                  </span>
                  <span className="text-right font-display font-bold text-fg">
                    {formatCurrency(m.valor)}
                  </span>
                </div>
              ))}
              <p className="mt-2 text-xs text-fg2">
                {receitas ? "O que entra" : "O que você paga"} este mês, por
                meio.
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};

const Kpi = ({
  label,
  value,
  sub,
  color = "text-fg",
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  className?: string;
}) => (
  <div className={cn("rounded-[16px] bg-bg px-4 py-3", className)}>
    <p className="text-[12.5px] font-semibold text-fg2">{label}</p>
    <p className={cn("font-display text-lg font-bold sm:text-[22px]", color)}>
      {value}
    </p>
    {sub && <p className="text-xs text-fg2">{sub}</p>}
  </div>
);

const Chip = ({
  on,
  n,
  onClick,
  children,
}: {
  on: boolean;
  n?: number;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cn(
      "flex h-[34px] items-center gap-[6px] whitespace-nowrap rounded-full border px-3 text-[12.5px] font-semibold transition-colors",
      on
        ? "border-fg bg-fg text-card"
        : "border-line bg-card text-fg hover:border-fg2",
    )}
  >
    {children}
    {n !== undefined && (
      <span
        className={cn(
          "rounded-full px-[6px] text-[11px] font-bold",
          on ? "bg-card/20" : "bg-track text-fg2",
        )}
      >
        {n}
      </span>
    )}
  </button>
);

const GraficoMeses = ({
  valores,
  hoje,
  selecionado,
  onSelect,
}: {
  valores: number[];
  hoje: Date;
  selecionado: number | null;
  onSelect: (k: number) => void;
}) => {
  const max = Math.max(...valores, 1);
  return (
    <div className="grid h-[150px] grid-cols-6 items-end gap-2 sm:grid-cols-12">
      {valores.map((v, k) => (
        <button
          key={k}
          type="button"
          onClick={() => onSelect(k)}
          aria-pressed={selecionado === k}
          aria-label={`${rotuloMes(k, hoje, true)}: ${formatCurrency(v)}`}
          className={cn(
            "h-full flex-col items-center justify-end gap-[5px]",
            // No celular cabem 6 meses; os outros aparecem do sm em diante.
            k < 6 ? "flex" : "hidden sm:flex",
          )}
        >
          <span className="whitespace-nowrap text-[10px] font-bold text-fg2 sm:text-[11px]">
            {v ? brlCurto(v) : "livre"}
          </span>
          <span
            className={cn(
              "w-full max-w-[44px] rounded-b-[4px] rounded-t-[8px] transition-colors",
              selecionado === k
                ? "bg-warning"
                : !v
                  ? "bg-track"
                  : k === 0
                    ? "bg-primary"
                    : "bg-primary/45",
            )}
            style={{ height: `${Math.max(4, Math.round((v / max) * 100))}px` }}
          />
          <span
            className={cn(
              "text-[10.5px] sm:text-[11.5px]",
              k === 0 ? "font-bold text-fg" : "text-fg2",
            )}
          >
            {rotuloMes(k, hoje)}
          </span>
        </button>
      ))}
    </div>
  );
};

const LinhaCompra = ({
  compra: c,
  hoje,
  renovacao,
  noMes,
  ativa,
  onClick,
}: {
  compra: CompraParcelada;
  hoje: Date;
  renovacao?: CompraParcelada;
  /** Lista de um mês escolhido: mostra a parcela que cai nele. */
  noMes?: { k: number; numero: number };
  ativa: boolean;
  onClick: () => void;
}) => {
  const ultimaDoMes =
    !!noMes && noMes.numero === c.totalParcelas && noMes.k > 0;
  const fim = ultimaDoMes
    ? `última em ${rotuloMes(noMes.k, hoje, true)}`
    : resumoFim(c, hoje, renovacao);
  const acabaAgora = fim === "acaba agora";
  const renova = !!renovacao && fim.startsWith("renova");
  const naoComecou = c.parcelaAtual === 0;
  const progresso = Math.round(
    ((noMes ? noMes.numero : c.parcelaAtual) / c.totalParcelas) * 100,
  );
  return (
    <div className="border-b border-line">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={ativa}
        className={cn(
          "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
          ativa
            ? "bg-primary-soft shadow-[inset_3px_0_0_rgb(var(--primary))]"
            : "hover:bg-card2",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-[6px]">
            <span className="truncate text-sm font-semibold text-fg">
              {c.descricao}
            </span>
            {acabaAgora && (
              <span className="hidden shrink-0 rounded-full bg-success/15 px-[7px] py-px text-[10.5px] font-bold text-success sm:inline">
                acaba agora
              </span>
            )}
            {renova && (
              <span className="shrink-0 rounded-full bg-track px-[7px] py-px text-[10.5px] font-bold text-fg2">
                renova
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs text-fg2">
            {[
              c.categoria?.nome,
              c.meioPagamento && nomeCurtoMeio(c.meioPagamento.nome),
              c.pessoa?.nome,
              `desde ${rotuloData(c.primeiraData)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="mt-[7px] flex items-center gap-2">
            <span className="h-[6px] flex-1 overflow-hidden rounded-full bg-track">
              <span
                className={cn(
                  "block h-full rounded-full",
                  acabaAgora ? "bg-success" : "bg-primary",
                )}
                style={{ width: `${progresso}%` }}
              />
            </span>
            <span className="whitespace-nowrap text-[11.5px] font-bold text-fg2">
              {noMes
                ? `parcela ${noMes.numero} de ${c.totalParcelas}`
                : naoComecou
                  ? `${c.totalParcelas}x`
                  : `${c.parcelaAtual} de ${c.totalParcelas}`}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block whitespace-nowrap font-display text-[15px] font-bold text-fg">
            {formatCurrency(c.valorParcela)}
            <span className="text-xs font-semibold text-fg2">/mês</span>
          </span>
          <span
            className={cn(
              "mt-0.5 block whitespace-nowrap text-xs",
              acabaAgora ? "font-semibold text-success" : "text-fg2",
            )}
          >
            {fim}
          </span>
        </span>
      </button>
    </div>
  );
};

const DetalheCompra = ({
  compra: c,
  hoje,
  renovacao,
}: {
  compra: CompraParcelada;
  hoje: Date;
  renovacao?: CompraParcelada;
}) => {
  const quadro = quadroDeParcelas(c, hoje);
  const kFim = quadro[quadro.length - 1]?.k ?? 0;
  const linkTransacoes = `${urlRouters.transactions}?${new URLSearchParams({
    search: c.descricao,
    startDate: c.primeiraData,
    endDate: c.ultimaData,
  }).toString()}`;
  return (
    <section
      aria-label="Detalhe da compra"
      className="flex flex-col gap-[14px] rounded-[22px] border-2 border-primary bg-card p-5"
    >
      <div className="flex items-start justify-between gap-[10px]">
        <div className="min-w-0">
          <p className="truncate text-[12.5px] text-fg2">
            {[
              c.categoria?.nome,
              c.meioPagamento && nomeCurtoMeio(c.meioPagamento.nome),
              c.pessoa?.nome,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h2 className="mt-1 font-display text-[22px] font-bold leading-tight text-fg">
            {c.descricao}
          </h2>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-primary-soft px-[10px] py-1 text-xs font-bold text-primary-strong dark:text-[#B3A9FF]">
          {c.totalParcelas}x de {formatCurrency(c.valorParcela)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          ["Total", c.valorTotal],
          ["Já foi", c.valorPago],
          ["Falta", c.valorRestante],
        ].map(([t, v]) => (
          <div key={t} className="rounded-[14px] bg-bg px-3 py-[10px]">
            <p className="text-[11.5px] text-fg2">{t}</p>
            <p className="mt-0.5 font-display text-[15px] font-bold text-fg">
              {formatCurrency(v)}
            </p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 text-xs font-bold text-fg2">Parcelas</p>
        <div className="grid grid-cols-6 gap-[6px]">
          {quadro.map((p) => (
            <span
              key={p.numero}
              title={`Parcela ${p.numero} · ${rotuloMes(p.k, hoje, true)}`}
              className={cn(
                "flex h-10 flex-col items-center justify-center rounded-[10px] leading-tight",
                p.estado === "paga" && "bg-success text-white",
                p.estado === "doMes" && "bg-primary text-white",
                p.estado === "aVencer" && "border border-line text-fg2",
              )}
            >
              <span className="text-[11px] font-bold">{p.numero}</span>
              <span className="text-[10px]">{p.mes}</span>
            </span>
          ))}
        </div>
        <div className="mt-[10px] flex flex-wrap gap-3 text-[11.5px] text-fg2">
          <Legenda className="bg-success" texto="já foi" />
          <Legenda className="bg-primary" texto="deste mês" />
          <Legenda className="border border-line" texto="a vencer" />
        </div>
      </div>

      <p
        className={cn(
          "rounded-[12px] px-3 py-[10px] text-[13px]",
          renovacao ? "bg-track text-fg" : "bg-success/10 text-success",
        )}
      >
        {(() => {
          if (renovacao)
            return `Acaba em ${rotuloData(c.ultimaData)}, mas já tem continuação: ${renovacao.totalParcelas}x de ${formatCurrency(renovacao.valorParcela)} a partir de ${rotuloData(renovacao.primeiraData)}, até ${rotuloData(renovacao.ultimaData)}.`;
          const quando =
            kFim <= 0
              ? "Esta é a última parcela."
              : `Termina em ${rotuloData(c.ultimaData)}.`;
          const aPartir = rotuloMes(Math.max(kFim, 0) + 1, hoje, true);
          const efeito =
            c.tipo === "receita"
              ? `deixam de entrar ${formatCurrency(c.valorParcela)} por mês`
              : `ficam ${formatCurrency(c.valorParcela)} livres por mês`;
          return `${quando} A partir de ${aPartir} ${efeito}.`;
        })()}
      </p>

      <Link
        to={linkTransacoes}
        className="flex h-[42px] items-center justify-center rounded-[12px] bg-fg text-[13.5px] font-semibold text-card"
      >
        Ver as parcelas em Transações
      </Link>
    </section>
  );
};

const Legenda = ({
  className,
  texto,
}: {
  className: string;
  texto: string;
}) => (
  <span className="flex items-center gap-[5px]">
    <span className={cn("size-[10px] rounded-[3px]", className)} />
    {texto}
  </span>
);

export default Parcelados;
