import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { formatCurrency, maskCurrencyInput, parseAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { type Aplicacao, dataBr, diaLocal } from "./investimentos.helpers";
import { comSinal, pctTexto } from "./InvestimentosHero";

/** Colunas da lista (cabeçalho e linhas usam a mesma grade). */
export const GRADE =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_100px_190px_130px_20px] sm:items-center sm:gap-[14px]";

interface AplicacaoLinhaProps {
  aplicacao: Aplicacao;
  aberta: boolean;
  onAlternar: () => void;
  onEditar: () => void;
  onInformar: (valor: number, onSalvo: () => void) => void;
  salvando: boolean;
}

/** Uma aplicação: a linha e, aberta, os detalhes dela. */
export const AplicacaoLinha = ({
  aplicacao: a,
  aberta,
  onAlternar,
  onEditar,
  onInformar,
  salvando,
}: AplicacaoLinhaProps) => {
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState(false);
  const [alterando, setAlterando] = useState(false);
  const idDetalhe = `aplicacao-${a.id}`;

  const pct =
    a.rendeu !== null && a.aplicado ? (a.rendeu / a.aplicado) * 100 : null;
  const rendimento =
    a.rendeu === null
      ? a.informarEm
        ? "Falta informar"
        : "Não informado"
      : `${comSinal(a.rendeu)}${pct === null ? "" : ` (${pctTexto(pct)})`}`;
  const tom =
    a.rendeu === null
      ? "text-warning"
      : a.rendeu < 0
        ? "text-danger"
        : "text-success";
  const meta = [a.produto, a.taxa, a.isentoIr && "isento de IR"]
    .filter(Boolean)
    .join(" · ");

  const dados: [string, string][] = [
    [
      "Vocês colocaram",
      a.aplicado === null ? "Não informado" : formatCurrency(a.aplicado),
    ],
    ["Vale hoje", formatCurrency(a.valor)],
  ];
  if (a.valorBruto) dados.push(["Valor bruto", formatCurrency(a.valorBruto)]);
  if (a.isentoIr) dados.push(["Imposto", "Isento de IR"]);
  else if (a.impostos) dados.push(["IR e IOF", formatCurrency(a.impostos)]);
  if (a.desde) dados.push(["Desde", dataBr(a.desde)]);
  if (a.vence) dados.push(["Vence em", dataBr(a.vence)]);
  if (a.carenciaAte) dados.push(["Carência até", dataBr(a.carenciaAte)]);
  if (a.informadoEm)
    dados.push([
      "Valor informado em",
      dataBr(diaLocal(new Date(a.informadoEm))),
    ]);
  dados.push(["Onde está", a.onde]);
  if (a.nomeOriginal) dados.push(["Nome na corretora", a.nomeOriginal]);

  const informar = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseAmount(valor);
    setErro(n <= 0);
    if (n > 0)
      onInformar(n, () => {
        setAlterando(false);
        setValor("");
      });
  };

  return (
    <div className="border-t border-line2 first:border-t-0">
      <button
        type="button"
        id={`${idDetalhe}-botao`}
        aria-expanded={aberta}
        aria-controls={idDetalhe}
        onClick={onAlternar}
        className={cn(
          "grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 rounded-[10px] px-[10px] py-[11px] text-left transition-colors hover:bg-primary/5",
          GRADE,
        )}
      >
        <span className="min-w-0">
          <span className="block truncate text-[14.5px] font-semibold">
            {a.nome}
          </span>
          <span className="block truncate text-[12.5px] text-fg2">{meta}</span>
        </span>
        <span className="col-start-1 row-start-2 text-[13px] text-fg2 sm:col-auto sm:row-auto">
          {a.vence ? (
            <>
              <span className="sm:hidden">vence </span>
              {dataBr(a.vence)}
            </>
          ) : (
            "Sem prazo"
          )}
        </span>
        <span
          className={cn(
            "col-start-2 row-start-2 whitespace-nowrap text-right text-[13px] font-semibold tabular-nums sm:col-auto sm:row-auto",
            tom,
          )}
        >
          {rendimento}
        </span>
        <span className="col-start-2 row-start-1 whitespace-nowrap text-right font-display text-[15.5px] font-bold tabular-nums sm:col-auto sm:row-auto">
          {formatCurrency(a.valor)}
        </span>
        <ChevronRight
          aria-hidden
          className={cn(
            "hidden size-4 text-muted transition-transform sm:block",
            aberta && "rotate-90",
          )}
        />
      </button>

      {aberta && (
        <div
          id={idDetalhe}
          role="region"
          aria-labelledby={`${idDetalhe}-botao`}
          className="mx-[10px] mb-[14px] mt-[2px] rounded-[14px] bg-card2 px-4 py-[14px]"
        >
          {(a.aplicado === null || alterando) &&
            (a.informarEm ? (
              <form
                onSubmit={informar}
                className="mb-[14px] flex flex-wrap items-center gap-[10px]"
              >
                <label className="flex flex-wrap items-center gap-[10px] text-[13.5px] font-semibold">
                  Quanto vocês colocaram aqui?
                  <input
                    type="text"
                    inputMode="numeric"
                    value={valor}
                    onChange={(e) => {
                      setValor(maskCurrencyInput(e.target.value));
                      setErro(false);
                    }}
                    placeholder="0,00"
                    aria-invalid={erro}
                    aria-describedby={erro ? `${idDetalhe}-erro` : undefined}
                    className="h-9 w-[130px] rounded-[10px] border border-line bg-card px-3 text-sm font-normal tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary aria-[invalid=true]:border-danger"
                  />
                </label>
                <button
                  type="submit"
                  disabled={salvando}
                  className="h-9 rounded-[10px] bg-fg px-[14px] text-[13px] font-semibold text-bg disabled:opacity-60"
                >
                  {salvando ? "Salvando…" : "Salvar"}
                </button>
                {erro && (
                  <p
                    id={`${idDetalhe}-erro`}
                    role="alert"
                    className="w-full text-[12.5px] text-danger"
                  >
                    Digite um valor maior que zero.
                  </p>
                )}
                {a.informarEm === "posicao" && (
                  <p className="w-full text-[12.5px] text-fg2">
                    A corretora não informa esse valor. Quando colocarem ou
                    tirarem dinheiro, atualizem aqui: a tela não percebe
                    sozinha.
                  </p>
                )}
              </form>
            ) : (
              <p className="mb-[14px] text-[13px] text-fg2">
                A corretora não informou quanto vocês colocaram aqui, por isso
                esta aplicação fica fora do rendimento total.
              </p>
            ))}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-5 gap-y-3">
            {dados.map(([t, v]) => (
              <div key={t} className="min-w-0">
                <dt className="text-[12px] text-fg2">{t}</dt>
                <dd className="mt-[2px] text-[13.5px] font-semibold tabular-nums [overflow-wrap:anywhere]">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          {a.informadoEm && !alterando && (
            <button
              type="button"
              onClick={() => setAlterando(true)}
              className="mt-[14px] text-[13px] font-semibold text-primary-strong hover:underline dark:text-[#B3A9FF]"
            >
              Alterar valor colocado
            </button>
          )}
          {a.manual && (
            <button
              type="button"
              onClick={onEditar}
              className="mt-[14px] text-[13px] font-semibold text-primary-strong hover:underline dark:text-[#B3A9FF]"
            >
              Editar
            </button>
          )}
        </div>
      )}
    </div>
  );
};
