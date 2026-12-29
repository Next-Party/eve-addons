import { EveGateList } from "@shared/components/EveGateList";
import { EveRouteDetours } from "@shared/components/EveRouteDetours";
import { EveRouteChoices, EveRouteMode, EveRouteStops } from "@shared/components/EveRouteFields";
import { EveSystem } from "@shared/components/EveSystem";
import { PanelBody } from "@shared/components/PanelBody";
import { PanelForm } from "@shared/components/PanelForm";
import { ApiError } from "@shared/host/api";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { initialRouteOptions, routeFromStops, useWatchedRoute } from "@shared/lib/eve-route";
import { type EveRoutePanel, type EveRouteSystem, eveSecurityStep, minutesSince } from "@shared/lib/eve-watch";
import { useMessages } from "@shared/lib/page-messages";
import { isPreview, usePanelOption, usePanelState, useShowRows } from "@shared/lib/panel";
import { type EveGateActivity, useEveGateCamps } from "@shared/lib/queries-eve";
import { useNow } from "@shared/lib/use-now";
import clsx from "clsx";
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import style from "./route-panel.module.css";
import { ROUTE_EDIT, ROUTE_MESSAGE } from "./RouteWatch";

/**
 * Como a edição abriu. Pelo clique, o kit do painel pede o teclado ao entrar num campo e devolve ao sair; pelo
 * atalho, a pessoa ainda está no jogo, então o próprio painel pede o teclado e devolve ao fechar.
 */
type Editing = "click" | "shortcut" | null;

/**
 * O painel da rota sobre o jogo: a barra de sistemas, os portões com naves destruídas, a edição completa da rota e os
 * portões perigosos agora. Tudo o que a interface do addon faz, sem precisar trocar de janela.
 */
export function RoutePanel() {
  const t = useT();
  const route = usePanelState<EveRoutePanel | null>(ROUTE_MESSAGE, (sample) => sample.route);
  const preview = useMemo(isPreview, []);
  const [editing, setEditing] = useState<Editing>(null);
  // O atalho da rota (a página de fundo ouve e avisa): abre a edição ou, se já estava aberta, fecha.
  useMessages((message) => {
    if (message.type === ROUTE_EDIT && !preview) setEditing((current) => (current ? null : "shortcut"));
  });
  // A idade da última nave destruída muda sem estado novo.
  const now = useNow(30_000, route !== null);
  // Opções do painel no cartão do overlay.
  const showCrumbs = usePanelOption("crumbs", true);
  const showGates = usePanelOption("gates", true);
  const showCamps = usePanelOption("camps", true);
  const campsLimit = usePanelOption("camps-count", 8);
  const campsOpenByDefault = usePanelOption("camps-open", false);
  const safestByDefault = usePanelOption<string>("mode", "safest") !== "shortest";
  // Aberta ou fechada pela pessoa; até ela mexer, vale a opção. Fica aqui para sobreviver à troca entre ver e editar.
  const [campsOpen, setCampsOpen] = useState<boolean | null>(null);

  if (editing && !preview) return <RouteForm grab={editing === "shortcut"} safestByDefault={safestByDefault} onDone={() => setEditing(null)} />;

  const camps = showCamps ? (
    <CampsSection preview={preview} limit={campsLimit} open={campsOpen ?? campsOpenByDefault} onToggle={() => setCampsOpen(!(campsOpen ?? campsOpenByDefault))} />
  ) : null;

  // Sem rota vigiada, o botão para escolher uma e os portões perigosos.
  if (!route) {
    return preview ? null : (
      <PanelBody label={t("eve.hudRoute")}>
        <button type="button" onClick={() => setEditing("click")} className="text-left font-semibold text-brand-300 hover:underline">
          {t("eve.routePanelSet")}
        </button>
        {camps}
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
            <button type="button" onClick={() => setEditing("click")} className="text-xs font-semibold text-brand-300 hover:underline">
              {t("eve.routePanelChange")}
            </button>
            <button type="button" onClick={() => useWatchedRoute.getState().setRoute(null)} className="text-xs text-ink-400 hover:text-ink-100">
              {t("eve.routeStop")}
            </button>
          </>
        )}
      </div>
      {showCrumbs && route.systems.length > 0 ? <RouteCrumbs systems={route.systems} gates={route.gates} /> : null}
      <EveRouteDetours compact avoided={route.avoided} systems={route.systems} outside={route.outside} wormholesDown={route.wormholesDown} />
      {route.failed ? <p className="text-danger-400">{route.failed}</p> : !route.live && route.failed === undefined ? <p className="text-warning-400">{t("eve.notLive")}</p> : null}
      {threats ? (
        <p className={clsx("font-bold", camped ? "text-danger-400" : "text-warning-400")}>{t("eve.routeCamped", { count: route.jumps, systems: threats })}</p>
      ) : route.live && route.intel.length === 0 ? (
        <p>{t("eve.routeClear", { count: route.jumps })}</p>
      ) : null}
      {route.intel.length > 0 ? <p className="font-bold text-danger-400">{t("eve.routeIntel", { systems: route.intel.join(", ") })}</p> : null}
      {(showGates ? route.gates : []).map((gate, index) => (
        <p key={index} className={gate.camped ? "text-danger-400" : "text-warning-400"}>
          <EveSystem name={gate.system} security={gate.security} /> → {gate.to} · {t("eve.routeKills", { count: gate.kills })} ·{" "}
          {t("eve.intelAge", { minutes: minutesSince(gate.lastKillAt, now) })}
        </p>
      ))}
      {camps}
    </PanelBody>
  );
}

/** Portões de exemplo para a prévia do cartão de opções, com nomes de sistemas reais e números inventados. */
function sampleCamps(now: number): EveGateActivity[] {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  return [
    { system: "Niarja", security: 0.5, to: "Madirmilire", kills: 4, lastKillAt: ago(6), camped: true },
    { system: "Rancer", security: 0.4, to: "Crielere", kills: 7, lastKillAt: ago(3), camped: true },
    { system: "Amamake", security: 0.4, to: "Osoggur", kills: 2, lastKillAt: ago(21), camped: false },
    { system: "Tama", security: 0.3, to: "Nourvukaiken", kills: 1, lastKillAt: ago(44), camped: false },
  ];
}

/**
 * Os portões perigosos agora (os mesmos da interface), recolhidos num título: aberto, cresce para baixo, sem empurrar
 * a rota. Só consulta com a opção ligada; na prévia, o exemplo.
 */
/** O máximo de "Portões visíveis" no manifesto: lá ele é "Todos". */
const CAMPS_ALL = 20;

function CampsSection({ preview, limit, open, onToggle }: { preview: boolean; limit: number; open: boolean; onToggle: () => void }) {
  const t = useT();
  const listId = useId();
  const query = useEveGateCamps(!preview);
  const sample = useMemo(() => (preview ? { live: true, gates: sampleCamps(Date.now()) } : null), [preview]);
  const data = sample ?? query.data;
  // Falhou: a lista anterior fica (cada portão diz há quanto tempo), mas uma vazia não quer dizer "nenhum camp".
  const failed = query.isError && !sample;
  const gates = data?.gates ?? [];
  const camped = gates.some((gate) => gate.camped);
  // "Portões visíveis": quantos aparecem de uma vez; o resto rola. No máximo ("Todos"), não limita.
  const box = useRef<HTMLDivElement>(null);
  useShowRows(box, limit >= CAMPS_ALL ? 0 : limit, [gates, open]);
  return (
    <div className="mt-1 border-t border-line pt-1">
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={onToggle} className="flex w-full items-center gap-1.5 text-left font-semibold text-ink-300 hover:text-ink-100">
        <span aria-hidden="true" className={clsx("inline-block transition-transform", open && "rotate-90")}>
          ▸
        </span>
        <span className="min-w-0 flex-1 truncate">{t("eve.campsTitle")}</span>
        {gates.length > 0 ? <span className={clsx("tabular-nums", camped ? "text-danger-400" : "text-warning-400")}>{gates.length}</span> : null}
      </button>
      {open ? (
        <div id={listId} className="mt-1 flex flex-col gap-1">
          {failed ? <p className="text-danger-400">{query.error instanceof ApiError ? query.error.message : t("eve.campsFailed")}</p> : null}
          {!failed && data && !data.live ? <p className="text-warning-400">{t("eve.notLive")}</p> : null}
          {!failed && data?.live && gates.length === 0 ? <p className="text-ink-400">{t("eve.campsEmpty")}</p> : null}
          {gates.length > 0 ? (
            <div ref={box}>
              <EveGateList compact gates={gates} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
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
          <EveSystem name={system.name} security={system.security} bold />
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

/**
 * A rota escolhida no próprio painel, sem trocar de janela: origem, paradas, destino e o tipo de rota, como na
 * interface. Aberta pelo atalho (`grab`), pede o teclado, põe o foco no primeiro campo e devolve ao fechar; voltar
 * ao jogo (a janela perde o foco) fecha, como o mercado.
 */
function RouteForm({ grab, safestByDefault, onDone }: { grab: boolean; safestByDefault: boolean; onDone: () => void }) {
  const t = useT();
  const watched = useWatchedRoute((state) => state.route);
  const [stops, setStops] = useState<string[]>(() => watched?.stops ?? ["", ""]);
  const [highSec, setHighSec] = useState(() => watched?.highSec ?? safestByDefault);
  const [options, setOptions] = useState(() => initialRouteOptions(watched));
  const ready = routeFromStops(stops, highSec, options);
  const form = useRef<HTMLFormElement>(null);

  // Sair do campo devolve ao jogo o teclado que o kit pediu; o que o painel pediu (`grab`) volta no efeito abaixo.
  const close = useRef(onDone);
  useEffect(() => {
    close.current = () => {
      (document.activeElement as HTMLElement | null)?.blur();
      onDone();
    };
  });

  useEffect(() => {
    if (!grab) return;
    desktopOverlayInteract(true);
    const first = form.current?.querySelector("input");
    first?.focus();
    first?.select();
    const leave = () => close.current();
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("blur", leave);
      desktopOverlayInteract(false);
    };
  }, [grab]);

  function submit() {
    if (!ready) return;
    useWatchedRoute.getState().setRoute(ready);
    close.current();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.defaultPrevented) close.current();
  }

  return (
    <PanelBody label={t("eve.hudRoute")}>
      <PanelForm ref={form} onSubmit={submit} onKeyDown={onKeyDown} className="flex flex-col gap-2">
        <EveRouteStops compact stops={stops} onChange={setStops} />
        <EveRouteMode compact highSec={highSec} onChange={setHighSec} />
        <EveRouteChoices compact options={options} onChange={setOptions} />
        <div className="flex items-center justify-end gap-2">
          {watched ? (
            <button
              type="button"
              onClick={() => {
                useWatchedRoute.getState().setRoute(null);
                close.current();
              }}
              className="mr-auto text-xs text-ink-400 hover:text-ink-100"
            >
              {t("eve.routeStop")}
            </button>
          ) : null}
          <button type="button" onClick={() => close.current()} className="rounded px-2 py-1 text-xs text-ink-400 hover:text-ink-100">
            {t("eve.routePanelCancel")}
          </button>
          <button type="submit" disabled={!ready} className="rounded bg-brand-500 px-3 py-1 text-xs font-semibold text-ink-100 hover:bg-brand-400 disabled:opacity-50">
            {t("eve.routePanelWatch")}
          </button>
        </div>
      </PanelForm>
    </PanelBody>
  );
}
