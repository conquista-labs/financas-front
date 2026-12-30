import { NavLink } from "react-router-dom";

import { cn } from "@/lib/utils";
import { urlRouters } from "@/presentation/router/router.definitions";

const ABAS = [
  { to: urlRouters.patrimony, label: "Visão geral" },
  { to: urlRouters.patrimonyInvestimentos, label: "Investimentos" },
];

/** Abas do Patrimônio: Visão geral (tudo) e Investimentos (cada aplicação). */
export const PatrimonioTabs = () => (
  <nav aria-label="Patrimônio" className="flex rounded-full bg-track p-1">
    {ABAS.map((aba) => (
      <NavLink
        key={aba.to}
        to={aba.to}
        end
        className={({ isActive }) =>
          cn(
            "flex h-8 items-center rounded-full px-[14px] text-[13px] font-semibold transition-colors",
            isActive
              ? "bg-card text-fg shadow-[0_1px_2px_rgba(23,22,27,0.08)]"
              : "text-fg2 hover:text-fg",
          )
        }
      >
        {aba.label}
      </NavLink>
    ))}
  </nav>
);
