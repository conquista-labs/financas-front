import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

import type { Patrimonio } from "@/domain/models";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/presentation/components/ui";
import {
  useGetPatrimonios,
  usePatrimonioMutations,
} from "@/presentation/hooks/api";

import { PatrimonioTabs, PatrimonyFormDialog } from "../components";
import { AplicacaoLinha, GRADE } from "./AplicacaoLinha";
import {
  type Agrupamento,
  agrupar,
  type Aplicacao,
  aplicacoesDe,
  type Classe,
  CLASSES,
  dataBr,
  diaLocal,
  divisaoPorClasse,
  faltaTexto,
  filtrar,
  itensDeInvestimento,
  proximosVencimentos,
  totaisDasAplicacoes,
} from "./investimentos.helpers";
import { InvestimentosHero, pctTexto } from "./InvestimentosHero";
import { useEvolucaoInvestimentos } from "./useEvolucaoInvestimentos";

const LISTA_COMPLETA = { page: 1, limit: 200 };
/** Lista curta se lê de uma vez: a busca só aparece acima disto. */
const BUSCA_A_PARTIR_DE = 8;

const AGRUPAMENTOS: { id: Agrupamento; label: string }[] = [
  { id: "nenhum", label: "Aplicações" },
  { id: "tipo", label: "Tipo" },
  { id: "onde", label: "Onde está" },
  { id: "vencimento", label: "Vencimento" },
];

const CARD = "rounded-[24px] border border-line bg-card px-5 py-[18px]";
const TITULO = "font-display text-[17px] font-bold";

const contagem = (n: number) => (n === 1 ? "1 aplicação" : `${n} aplicações`);

const atualizadaEm = (i: Patrimonio) =>
  `${i.descricao}: ${
    i.sincronizadoEm
      ? `atualizado em ${new Date(i.sincronizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
      : "ainda não atualizado"
  }`;

/**
 * Patrimônio · Investimentos: cada aplicação numa linha (as posições da
 * corretora e o que é lançado à mão), quanto colocaram, quanto rendeu, como
 * está dividido e o que vence primeiro.
 */
const Investimentos = () => {
  const [dialog, setDialog] = useState<{
    open: boolean;
    item: Patrimonio | null;
  }>({ open: false, item: null });
  const [aberta, setAberta] = useState<string | null>(null);
  const [classe, setClasse] = useState<Classe | null>(null);
  const [busca, setBusca] = useState("");
  const [por, setPor] = useState<Agrupamento>("tipo");

  const patrimonios = useGetPatrimonios(LISTA_COMPLETA);
  const { update, informarPosicao } = usePatrimonioMutations();

  const itens = useMemo(
    () => itensDeInvestimento(patrimonios.data?.data?.rows ?? []),
    [patrimonios.data],
  );
  const evolucao = useEvolucaoInvestimentos(itens);
  const aplicacoes = useMemo(() => aplicacoesDe(itens), [itens]);

  const hoje = diaLocal(new Date());
  const totais = totaisDasAplicacoes(aplicacoes);
  const divisao = divisaoPorClasse(aplicacoes);
  const vencimentos = proximosVencimentos(aplicacoes, hoje);
  const grupos = agrupar(filtrar(aplicacoes, { busca, classe }), por, hoje);

  const limpar = () => {
    setBusca("");
    setClasse(null);
  };

  /** Abre a aplicação na lista, tirando o filtro que poderia escondê-la. */
  const abrir = (a: Aplicacao) => {
    // Já com a linha na tela, para poder rolar e focar nela.
    flushSync(() => {
      limpar();
      setAberta(a.id);
    });
    const botao = document.getElementById(`aplicacao-${a.id}-botao`);
    botao?.scrollIntoView({ block: "center" });
    botao?.focus({ preventScroll: true });
  };

  const informar = (a: Aplicacao, valor: number, onSalvo: () => void) => {
    const aoTerminar = {
      onSuccess: () => {
        onSalvo();
        toast.success("Pronto. O rendimento foi recalculado.");
      },
      onError: (e: Error) => toast.error(e.message),
    };
    if (a.informarEm === "posicao")
      informarPosicao.mutate({ id: a.id, valor }, aoTerminar);
    else
      update.mutate(
        { id: a.item.id, body: { valorInicial: valor } },
        aoTerminar,
      );
  };

  return (
    <div className="flex animate-om-fade flex-col gap-4 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[26px] font-bold -tracking-[0.03em] text-fg sm:text-[30px]">
            Patrimônio
          </h1>
          <PatrimonioTabs />
        </div>
        <button
          type="button"
          onClick={() => setDialog({ open: true, item: null })}
          className="h-10 rounded-full border border-line bg-card px-4 text-[13px] font-semibold text-fg transition-colors hover:bg-bg"
        >
          + Investimento
        </button>
      </header>

      {patrimonios.isLoading ? (
        <>
          <Skeleton className="h-[300px] rounded-[26px]" />
          <Skeleton className="h-[160px] rounded-[24px]" />
          <Skeleton className="h-[260px] rounded-[24px]" />
        </>
      ) : patrimonios.isError ? (
        <div className={cn(CARD, "py-16 text-center text-sm")}>
          <p className="font-semibold">
            Não deu para carregar os investimentos.
          </p>
          <button
            type="button"
            onClick={() => patrimonios.refetch()}
            className="mt-2 font-semibold text-primary-strong hover:underline dark:text-[#B3A9FF]"
          >
            Tentar de novo
          </button>
        </div>
      ) : aplicacoes.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-line bg-card/50 px-6 py-16 text-center">
          <p className="text-sm font-semibold text-fg">
            Nenhum investimento ainda
          </p>
          <p className="mt-1 text-sm text-fg2">
            Adicione uma aplicação ou reserva para acompanhar quanto ela rende.
          </p>
        </div>
      ) : (
        <>
          <InvestimentosHero
            {...totais}
            onVerFaltam={() =>
              abrir(totais.faltam.find((a) => a.informarEm) ?? totais.faltam[0])
            }
            atualizacoes={itens.filter((i) => i.pluggyItemId).map(atualizadaEm)}
            meses={evolucao.meses}
            evolucaoCarregando={evolucao.isLoading}
            evolucaoComErro={evolucao.isError}
          />

          <div className="flex flex-wrap items-stretch gap-4">
            <section
              aria-label="Como está dividido"
              className={cn(CARD, "min-w-0 flex-[1.6_1_300px]")}
            >
              <h2 className={TITULO}>Como está dividido</h2>
              <div
                role="img"
                aria-label={divisao
                  .map((c) => `${c.label} ${pctTexto(c.pct)}`)
                  .join(", ")}
                className="mt-[14px] flex h-[14px] gap-[3px] overflow-hidden rounded-full"
              >
                {divisao.map((c) => (
                  <span
                    key={c.id}
                    className={cn(classe && classe !== c.id && "opacity-30")}
                    style={{ flex: c.valor, backgroundColor: c.cor }}
                  />
                ))}
              </div>
              <div className="mt-[14px] grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
                {divisao.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={classe === c.id}
                    onClick={() => {
                      setClasse(classe === c.id ? null : c.id);
                      setAberta(null);
                    }}
                    className={cn(
                      "min-w-0 rounded-[14px] border px-3 py-[10px] text-left transition-colors",
                      classe === c.id
                        ? "border-primary/50 bg-primary-soft"
                        : "border-line2 hover:bg-bg",
                    )}
                  >
                    <span className="flex items-center gap-[7px] text-[12.5px] text-fg2">
                      <span
                        aria-hidden
                        className="size-[10px] shrink-0 rounded-[3px]"
                        style={{ backgroundColor: c.cor }}
                      />
                      {c.label}
                    </span>
                    <span className="mt-1 block font-display text-[17px] font-bold tabular-nums">
                      {pctTexto(c.pct)}
                    </span>
                    <span className="block text-[12.5px] tabular-nums text-fg2">
                      {formatCurrency(c.valor)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {vencimentos.length > 0 && (
              <section
                aria-label="Próximos vencimentos"
                className={cn(CARD, "min-w-0 flex-[1_1_300px]")}
              >
                <h2 className={TITULO}>Próximos vencimentos</h2>
                {vencimentos.map(({ aplicacao: a, vence, dias }) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => abrir(a)}
                    className="mt-2 flex w-full items-center gap-3 rounded-[10px] py-2 text-left transition-colors hover:bg-primary/5"
                  >
                    <span
                      className={cn(
                        "w-[72px] shrink-0 rounded-[10px] px-1 py-[6px] text-center text-[12.5px] font-bold",
                        dias <= 30
                          ? "bg-warning/10 text-warning"
                          : "bg-bg text-fg2",
                      )}
                    >
                      {faltaTexto(dias)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {a.nome}
                      </span>
                      <span className="block text-[12.5px] text-fg2">
                        vence em {dataBr(vence)}
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-display text-[14.5px] font-bold tabular-nums">
                      {formatCurrency(a.valor)}
                    </span>
                  </button>
                ))}
              </section>
            )}
          </div>

          <section aria-label="Aplicações" className={cn(CARD, "pb-[10px]")}>
            <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[10px]">
              <h2 className={cn(TITULO, "mr-auto")}>
                {contagem(aplicacoes.length)}
              </h2>
              {aplicacoes.length > BUSCA_A_PARTIR_DE && (
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => {
                    setBusca(e.target.value);
                    setAberta(null);
                  }}
                  placeholder="Buscar aplicação"
                  aria-label="Buscar aplicação"
                  className="h-9 w-full rounded-[10px] border border-line bg-bg px-3 text-[13px] outline-none placeholder:text-fg2 focus-visible:ring-2 focus-visible:ring-primary sm:w-[200px]"
                />
              )}
              {aplicacoes.length > 1 && (
                <div
                  role="group"
                  aria-label="Ver por"
                  className="flex rounded-xl bg-bg p-[3px]"
                >
                  {AGRUPAMENTOS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={por === g.id}
                      onClick={() => setPor(g.id)}
                      className={cn(
                        "h-[30px] whitespace-nowrap rounded-[9px] px-2 sm:px-3 text-[13px] font-semibold transition-colors",
                        por === g.id
                          ? "bg-card text-fg"
                          : "text-fg2 hover:text-fg",
                      )}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {classe && (
              <button
                type="button"
                onClick={() => setClasse(null)}
                className="mt-3 flex h-8 items-center gap-2 rounded-full bg-primary-soft px-3 text-[13px] font-semibold text-primary-strong dark:text-[#B3A9FF]"
              >
                Só {CLASSES.find((c) => c.id === classe)?.label.toLowerCase()}
                <X className="size-3" aria-hidden />
                <span className="sr-only">Tirar filtro</span>
              </button>
            )}

            {grupos.length > 0 && (
              <div
                aria-hidden
                className={cn(
                  "hidden px-[10px] pb-1 pt-[14px] text-[12px] text-fg2",
                  GRADE,
                )}
              >
                <span>Aplicação</span>
                <span>Vence</span>
                <span className="text-right">Rendeu</span>
                <span className="text-right">Vale hoje</span>
                <span />
              </div>
            )}

            {grupos.map((g) => (
              <div key={g.titulo} className="mt-[10px]">
                {g.titulo && (
                  <h3 className="flex justify-between gap-3 rounded-[10px] bg-bg px-[10px] py-2 text-[13px] font-semibold">
                    <span>
                      {g.titulo}
                      <span className="ml-[7px] font-medium text-fg2">
                        {contagem(g.aplicacoes.length)}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {formatCurrency(g.valor)}
                    </span>
                  </h3>
                )}
                <div>
                  {g.aplicacoes.map((a) => (
                    <AplicacaoLinha
                      key={a.id}
                      aplicacao={a}
                      aberta={aberta === a.id}
                      onAlternar={() =>
                        setAberta(aberta === a.id ? null : a.id)
                      }
                      onEditar={() => setDialog({ open: true, item: a.item })}
                      onInformar={(v, onSalvo) => informar(a, v, onSalvo)}
                      salvando={update.isPending || informarPosicao.isPending}
                    />
                  ))}
                </div>
              </div>
            ))}

            {grupos.length === 0 && (
              <p className="px-[10px] py-8 text-center text-sm text-fg2">
                Nenhuma aplicação encontrada.{" "}
                <button
                  type="button"
                  onClick={limpar}
                  className="font-semibold text-primary-strong hover:underline dark:text-[#B3A9FF]"
                >
                  Limpar busca
                </button>
              </p>
            )}
          </section>
        </>
      )}

      <PatrimonyFormDialog
        item={dialog.item}
        categoriaInicial="investimento"
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
};

export default Investimentos;
