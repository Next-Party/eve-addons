import clsx from "clsx";
import { useT } from "../i18n";
import { formatRelativeTime } from "../lib/format";
import type { EveGateActivity } from "../lib/queries-eve";
import { EveSystem } from "./EveSystem";

/** Cor de fundo: verde sem naves destruídas na última hora, amarelo com alguma, vermelho com camp. */
export function gateDangerColor(kills: number, camped: boolean): string {
  return camped ? "bg-danger-500/20" : kills > 0 ? "bg-warning-400/15" : "bg-success-500/10";
}

function GateLine({ gate }: { gate: EveGateActivity }) {
  const t = useT();
  return (
    <p className={gate.camped ? "text-xs font-semibold text-danger-400" : "text-xs text-warning-400"}>
      {gate.camped ? `${t("eve.gateCamp", { system: gate.to })} · ` : null}
      {t("eve.gateKills", { count: gate.kills, system: gate.to })} · {formatRelativeTime(gate.lastKillAt)}
    </p>
  );
}

/**
 * Portões com naves destruídas, do mais perigoso ao menos (a ordem é da API). A interface mostra em cartão; o painel
 * sobre o jogo, compacto e sem o fundo colorido, que pesaria sobre a tela do jogo.
 */
export function EveGateList({ gates, compact = false }: { gates: readonly EveGateActivity[]; compact?: boolean }) {
  if (compact) {
    return (
      <ul className="flex flex-col gap-1">
        {gates.map((gate, index) => (
          <li key={`${index}-${gate.system}>${gate.to}`}>
            <EveSystem name={gate.system} security={gate.security} bold={gate.camped} />
            <GateLine gate={gate} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[14px] border border-line-strong bg-base-850">
      {gates.map((gate, index) => (
        <li key={`${index}-${gate.system}>${gate.to}`} className={clsx("px-4 py-2 text-sm", gateDangerColor(gate.kills, gate.camped))}>
          <EveSystem name={gate.system} security={gate.security} />
          <GateLine gate={gate} />
        </li>
      ))}
    </ul>
  );
}
