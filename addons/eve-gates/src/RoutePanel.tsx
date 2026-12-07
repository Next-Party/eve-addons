import { PanelBody } from "@shared/components/PanelBody";
import { useT } from "@shared/i18n";
import { type EveRoutePanel, type EveRouteSystem, eveSecurity, eveSecurityStep, minutesSince } from "@shared/lib/eve-watch";
import { usePanelState } from "@shared/lib/panel";
import type { EveGateActivity } from "@shared/lib/queries-eve";
import { useNow } from "@shared/lib/use-now";
import clsx from "clsx";
import { type CSSProperties, useState } from "react";
import style from "./route-panel.module.css";
import { ROUTE_MESSAGE } from "./RouteWatch";

/** O painel da rota sobre o jogo: a barra de sistemas, os portões com mortes e há quanto tempo. */
export function RoutePanel() {
  const t = useT();
  const route = usePanelState<EveRoutePanel | null>(ROUTE_MESSAGE, (sample) => sample.route);
  // A idade da última morte muda sem estado novo.
  const now = useNow(30_000, route !== null);
  // Sem rota vigiada, nada sobre o jogo.
  if (!route) return null;
  const threats = [...new Set(route.gates.map((gate) => gate.system))].join(", ");
  const camped = route.gates.some((gate) => gate.camped);
  return (
    <PanelBody label={t("eve.hudRoute")}>
      <p className="truncate text-ink-400">{route.stops.join(" → ")}</p>
      <RouteCrumbs systems={route.systems} gates={route.gates} />
      {!route.live ? <p className="text-warning-400">{t("eve.notLive")}</p> : null}
      {threats ? (
        <p className={clsx("font-bold", camped ? "text-danger-400" : "text-warning-400")}>{t("eve.routeCamped", { count: route.jumps, systems: threats })}</p>
      ) : route.live && route.intel.length === 0 ? (
        <p>{t("eve.routeClear", { count: route.jumps })}</p>
      ) : null}
      {route.intel.length > 0 ? <p className="font-bold text-danger-400">{t("eve.routeIntel", { systems: route.intel.join(", ") })}</p> : null}
      {route.gates.map((gate, index) => (
        <p key={index} className={gate.camped ? "text-danger-400" : "text-warning-400"}>
          <Security value={gate.security} /> <span className="text-ink-100">{gate.system}</span> → {gate.to} · {t("eve.routeKills", { count: gate.kills })} ·{" "}
          {t("eve.intelAge", { minutes: minutesSince(gate.lastKillAt, now) })}
        </p>
      ))}
    </PanelBody>
  );
}

/** O número da segurança na cor do jogo, antes do nome do sistema. */
function Security({ value }: { value: number }) {
  return <span style={{ color: `var(--eve-security-${eveSecurityStep(value)})` }}>{eveSecurity(value)}</span>;
}

const CRUMB_ALERT = { camped: "eve.crumbCamped", intel: "eve.crumbIntel", kills: "eve.crumbKills" } as const;

/**
 * A rota como a barra de quadrados do jogo: um por sistema, na cor da segurança, com o alerta em volta. Com o mouse em
 * cima, o nome e o alerta.
 */
function RouteCrumbs({ systems, gates }: { systems: EveRouteSystem[]; gates: EveGateActivity[] }) {
  const t = useT();
  const [hovered, setHovered] = useState<number | null>(null);
  const system = hovered === null ? null : systems[hovered];
  const gate = system ? gates.find((item) => item.system === system.name) : undefined;
  return (
    <div className="relative" onPointerLeave={() => setHovered(null)}>
      <ol className={style.crumbs}>
        {systems.map((item, index) => (
          <li
            key={`${index}-${item.name}`}
            onPointerEnter={() => setHovered(index)}
            className={clsx(style.crumb, item.alert ? style[item.alert] : index === 0 && style.here)}
            style={{ "--crumb": `var(--eve-security-${eveSecurityStep(item.security)})` } as CSSProperties}
          />
        ))}
      </ol>
      {system ? (
        <p role="tooltip" className={clsx(style.tip, "absolute top-full left-0 z-10 border border-line-strong bg-base-950 px-2 py-1 whitespace-nowrap")}>
          <Security value={system.security} /> <span className="font-bold text-ink-100">{system.name}</span>
          {system.alert ? (
            <span className={system.alert === "kills" ? "text-warning-400" : "text-danger-400"}>
              {" · "}
              {t(CRUMB_ALERT[system.alert])}
              {gate ? ` → ${gate.to} · ${t("eve.routeKills", { count: gate.kills })}` : ""}
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
