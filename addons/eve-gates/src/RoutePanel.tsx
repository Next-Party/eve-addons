import { PanelBody } from "@shared/components/PanelBody";
import { useT } from "@shared/i18n";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { useWatchedRoute } from "@shared/lib/eve-route";
import { type EveRoutePanel, type EveRouteSystem, eveSecurity, eveSecurityStep, minutesSince } from "@shared/lib/eve-watch";
import { isPreview, usePanelState } from "@shared/lib/panel";
import type { EveGateActivity } from "@shared/lib/queries-eve";
import { useNow } from "@shared/lib/use-now";
import clsx from "clsx";
import { type CSSProperties, type FormEvent, useMemo, useState } from "react";
import style from "./route-panel.module.css";
import { ROUTE_MESSAGE } from "./RouteWatch";

/** O painel da rota sobre o jogo: a barra de sistemas, os portões com mortes e há quanto tempo. */
export function RoutePanel() {
  const t = useT();
  const route = usePanelState<EveRoutePanel | null>(ROUTE_MESSAGE, (sample) => sample.route);
  const preview = useMemo(isPreview, []);
  // Escolher a rota sem sair do jogo: o formulário abre pelo "Definir rota" ou "Trocar".
  const [editing, setEditing] = useState(false);
  // A idade da última morte muda sem estado novo.
  const now = useNow(30_000, route !== null);
  if (editing && !preview) return <RouteForm onDone={() => setEditing(false)} />;
  // Sem rota vigiada, só o atalho para escolher uma.
  if (!route) {
    return preview ? null : (
      <PanelBody label={t("eve.hudRoute")}>
        <button type="button" onClick={() => setEditing(true)} className="text-left font-semibold text-brand-300 hover:underline">
          {t("eve.routePanelSet")}
        </button>
      </PanelBody>
    );
  }
  const threats = [...new Set(route.gates.map((gate) => gate.system))].join(", ");
  const camped = route.gates.some((gate) => gate.camped);
  return (
    <PanelBody label={t("eve.hudRoute")}>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-ink-400">{route.stops.join(" → ")}</p>
        {preview ? null : (
          <>
            <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-brand-300 hover:underline">
              {t("eve.routePanelChange")}
            </button>
            <button type="button" onClick={() => useWatchedRoute.getState().setRoute(null)} className="text-xs text-ink-400 hover:text-ink-100">
              {t("eve.routeStop")}
            </button>
          </>
        )}
      </div>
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

const FIELD = "h-8 min-w-0 flex-1 rounded border border-line-strong bg-base-950 px-2 text-sm text-ink-100";

/**
 * A rota escolhida no próprio painel, sem trocar de janela. Digitar precisa do teclado: o painel o pede ao host enquanto
 * um campo está em foco e devolve ao sair (o jogo volta a receber as teclas).
 */
function RouteForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const watched = useWatchedRoute((state) => state.route);
  const [from, setFrom] = useState(watched?.stops[0] ?? "");
  const [to, setTo] = useState(watched?.stops.at(-1) ?? "");
  const [highSec, setHighSec] = useState(watched?.highSec ?? true);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!from.trim() || !to.trim()) return;
    useWatchedRoute.getState().setRoute({ stops: [from.trim(), to.trim()], highSec });
    desktopOverlayInteract(false);
    onDone();
  }

  const typing = { onFocus: () => desktopOverlayInteract(true), onBlur: () => desktopOverlayInteract(false) };
  return (
    <PanelBody label={t("eve.hudRoute")}>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input aria-label={t("eve.routeFrom")} placeholder={t("eve.routeFrom")} value={from} maxLength={40} onChange={(event) => setFrom(event.target.value)} className={FIELD} {...typing} />
          <input aria-label={t("eve.routeTo")} placeholder={t("eve.routeTo")} value={to} maxLength={40} onChange={(event) => setTo(event.target.value)} className={FIELD} {...typing} />
        </div>
        <label className="flex items-center gap-2 text-xs text-ink-300">
          <input type="checkbox" checked={highSec} onChange={(event) => setHighSec(event.target.checked)} className="accent-brand-500" />
          {t("eve.routeSafest")}
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              desktopOverlayInteract(false);
              onDone();
            }}
            className="rounded px-2 py-1 text-xs text-ink-400 hover:text-ink-100"
          >
            {t("eve.routePanelCancel")}
          </button>
          <button type="submit" disabled={!from.trim() || !to.trim()} className="rounded bg-brand-500 px-3 py-1 text-xs font-semibold text-ink-100 hover:bg-brand-400 disabled:opacity-50">
            {t("eve.routePanelWatch")}
          </button>
        </div>
      </form>
    </PanelBody>
  );
}
