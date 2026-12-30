import { useState } from "react";

import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

import { labelMesRef, trechosDaLinha } from "../patrimony.helpers";
import type { Aplicacao, MesDaEvolucao } from "./investimentos.helpers";

const W = 600;
const H = 130;

export const comSinal = (v: number) =>
  `${v < 0 ? "- " : "+ "}${formatCurrency(Math.abs(v))}`;

export const pctTexto = (v: number) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Valor somado mês a mês; tocar num mês mostra o valor dele. */
const Evolucao = ({ todos }: { todos: MesDaEvolucao[] }) => {
  const [periodo, setPeriodo] = useState(12);
  const [escolhido, setEscolhido] = useState<string | null>(null);

  // N meses atrás até hoje = N + 1 pontos.
  const meses = todos.slice(-(periodo + 1));
  const com = meses.filter(
    (m): m is MesDaEvolucao & { valor: number } => m.valor !== null,
  );
  if (com.length < 2)
    return (
      <p className="rounded-[14px] bg-white/[.07] px-4 py-6 text-center text-[13px] text-[#D9D6E3]">
        O gráfico aparece aqui a partir do mês que vem, com o segundo mês
        registrado.
      </p>
    );

  const valores = com.map((m) => m.valor);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const x = (i: number) => ((i + 0.5) / meses.length) * W;
  const y = (v: number) =>
    max === min ? H / 2 : H - 12 - ((v - min) / (max - min)) * (H - 24);
  const ponto = (i: number) =>
    `${x(i).toFixed(1)},${y(meses[i].valor ?? 0).toFixed(1)}`;
  const trechos = trechosDaLinha(
    meses.map((m) => (m.valor === null ? null : { estimado: m.estimado })),
  );
  const primeiro = com[0];
  const ultimo = com[com.length - 1];
  const sel = meses.find((m) => m.mes === escolhido) ?? ultimo;
  const area = [
    `${x(meses.indexOf(primeiro)).toFixed(1)},${H}`,
    ...meses.flatMap((m, i) => (m.valor === null ? [] : [ponto(i)])),
    `${x(meses.indexOf(ultimo)).toFixed(1)},${H}`,
  ].join(" ");

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-[10px]">
        <div aria-live="polite">
          <p className="text-[13px] text-[#B9B5C6]">
            Valor em {labelMesRef(sel.mes)}
            {sel.valor !== null && sel.estimado && " (estimado)"}
          </p>
          <p className="mt-[3px] font-display text-lg font-bold tabular-nums">
            {sel.valor === null
              ? "Sem registro neste mês"
              : formatCurrency(sel.valor)}
          </p>
        </div>
        {todos.length > 7 && (
          <div
            role="group"
            aria-label="Período"
            className="flex rounded-full bg-white/10 p-[3px]"
          >
            {[6, 12].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={periodo === n}
                onClick={() => {
                  setPeriodo(n);
                  setEscolhido(null);
                }}
                className={cn(
                  "h-7 rounded-full px-3 text-[12.5px] font-semibold transition-colors",
                  periodo === n
                    ? "bg-white text-[#16151C]"
                    : "text-[#D9D6E3] hover:text-white",
                )}
              >
                {n} meses
              </button>
            ))}
          </div>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        preserveAspectRatio="none"
        role="img"
        aria-label={`De ${formatCurrency(primeiro.valor)} em ${labelMesRef(primeiro.mes)} para ${formatCurrency(ultimo.valor)} em ${labelMesRef(ultimo.mes)}`}
        className="mt-[14px] block overflow-visible"
      >
        <polygon points={area} fill="#9D91FF" fillOpacity={0.14} />
        {trechos.map((t) => (
          <polyline
            key={t.de}
            points={`${ponto(t.de)} ${ponto(t.ate)}`}
            fill="none"
            stroke="#9D91FF"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={t.tracejado ? "2 7" : undefined}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="mt-[6px] flex">
        {meses.map((m) => (
          <button
            key={m.mes}
            type="button"
            aria-pressed={m === sel}
            aria-label={`${labelMesRef(m.mes)}: ${m.valor === null ? "sem registro" : formatCurrency(m.valor)}${m.valor !== null && m.estimado ? ", estimado" : ""}`}
            onClick={() => setEscolhido(m.mes)}
            className={cn(
              "h-7 min-w-0 flex-1 rounded-lg text-[12px] transition-colors",
              m === sel
                ? "bg-white/15 font-bold text-white"
                : "text-[#B9B5C6] hover:text-white",
            )}
          >
            {labelMesRef(m.mes).slice(0, 3)}
          </button>
        ))}
      </div>
      <div className="mt-3 border-t border-white/10 pt-3 text-[13px] text-[#B9B5C6]">
        <p>
          Desde {labelMesRef(primeiro.mes)}{" "}
          <strong className="tabular-nums text-white">
            {comSinal(ultimo.valor - primeiro.valor)}
          </strong>
          , somando dinheiro novo e rendimento
        </p>
        {trechos.some((t) => t.tracejado) && (
          <p className="mt-1 text-[12px]">
            Tracejado: meses sem registro completo.
          </p>
        )}
      </div>
    </>
  );
};

interface InvestimentosHeroProps {
  total: number;
  colocado: number | null;
  rendeu: number | null;
  pct: number | null;
  faltam: Aplicacao[];
  onVerFaltam: () => void;
  /** Conexões e quando cada uma foi atualizada. */
  atualizacoes: string[];
  meses: MesDaEvolucao[];
  evolucaoCarregando: boolean;
  evolucaoComErro: boolean;
}

/** Topo da tela: quanto há, quanto colocaram, quanto rendeu e a evolução. */
export const InvestimentosHero = ({
  total,
  colocado,
  rendeu,
  pct,
  faltam,
  onVerFaltam,
  atualizacoes,
  meses,
  evolucaoCarregando,
  evolucaoComErro,
}: InvestimentosHeroProps) => {
  const tom = (rendeu ?? 0) < 0 ? "text-[#FF9A9E]" : "text-[#6EE0A9]";
  return (
    <section className="flex flex-wrap gap-7 rounded-[26px] bg-sidebar px-5 py-6 text-white dark:bg-[linear-gradient(160deg,#241E4A,#17152A)] dark:shadow-[inset_0_0_0_1px_#352E66] sm:px-[26px]">
      <div className="flex min-w-0 flex-[1_1_280px] flex-col">
        <p className="text-sm text-[#B9B5C6]">Investimentos e reservas</p>
        <p className="mt-[6px] font-display text-[36px] font-bold leading-none -tracking-[0.04em] tabular-nums sm:text-[44px]">
          {formatCurrency(total)}
        </p>
        {colocado !== null && rendeu !== null && (
          <div className="mt-[22px] flex flex-wrap gap-x-7 gap-y-3 text-[13px]">
            <span>
              <span className="text-[#B9B5C6]">Vocês colocaram</span>
              <strong className="block font-display text-xl tabular-nums">
                {formatCurrency(colocado)}
              </strong>
            </span>
            <span>
              <span className="text-[#B9B5C6]">Rendeu</span>
              <span className={cn("block", tom)}>
                <strong className="font-display text-xl tabular-nums">
                  {comSinal(rendeu)}
                </strong>
                {pct !== null && (
                  <span className="ml-2 font-semibold">({pctTexto(pct)})</span>
                )}
              </span>
            </span>
          </div>
        )}
        {faltam.length > 0 && (
          <p className="mt-4 rounded-[14px] bg-white/[.07] px-[14px] py-3 text-[13px] leading-[1.45] text-[#D9D6E3]">
            {faltam.length === 1
              ? "1 aplicação está sem o valor colocado e ficou fora do rendimento."
              : `${faltam.length} aplicações estão sem o valor colocado e ficaram fora do rendimento.`}{" "}
            <button
              type="button"
              onClick={onVerFaltam}
              className="font-semibold text-[#CFC8FF] underline underline-offset-[3px]"
            >
              {faltam.some((a) => a.informarEm) ? "Informar agora" : "Ver qual"}
            </button>
          </p>
        )}
        {atualizacoes.length > 0 && (
          <div className="mt-auto pt-4 text-[12.5px] text-[#B9B5C6]">
            {atualizacoes.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-[1.6_1_300px]">
        {evolucaoCarregando ? (
          <div className="h-[230px] animate-pulse rounded-[14px] bg-white/[.07]" />
        ) : evolucaoComErro ? (
          <p className="rounded-[14px] bg-white/[.07] px-4 py-6 text-center text-[13px] text-[#D9D6E3]">
            Não deu para carregar a evolução. Atualize a página para tentar de
            novo.
          </p>
        ) : (
          <Evolucao todos={meses} />
        )}
      </div>
    </section>
  );
};
