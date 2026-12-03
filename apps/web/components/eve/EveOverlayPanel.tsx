"use client";

import clsx from "clsx";
import dynamic from "next/dynamic";
import { Children, type ReactNode, useEffect, useRef, useState } from "react";
import hudStyle from "@/components/eve/eve-hud.module.css";
import { EveOverlayControls, HUD_NAMES } from "@/components/eve/EveOverlayControls";
import { OverlayShortcutRows } from "@/components/eve/OverlayShortcutRows";
import { Button } from "@/components/ui/Button";
import { LayoutIcon } from "@/components/ui/icons";
import { dragHud, EVE_HUD_WIDTH, type EveHud, hasOverlayButton, placeHud, tellOverlayApp, useEveOverlayLayout } from "@/lib/eve-overlay-layout";
import { scanSummary, THREAT_COLOR } from "@/lib/eve-threat";
import { type EveLocalResult, type EveOverlayState, eveSecurity } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";

const EveMarketView = dynamic(() => import("@/components/eve/EveMarketView").then((module) => module.EveMarketView), { ssr: false });

/** O atalho do editor dá o foco a esta janela; com o jogo na frente, ela nunca tem. */
function useEditing(): boolean {
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const update = () => setEditing(document.hasFocus());
    const leave = (event: KeyboardEvent) => {
      if (event.key === "Escape") tellOverlayApp({ done: true });
    };
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    window.addEventListener("keydown", leave);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      window.removeEventListener("keydown", leave);
    };
  }, []);
  return editing;
}

/** Os HUDs do EVE sobre o jogo (ADR 0080) e, com o atalho, o editor deles: grade, arrastar, tamanho, travar e o que mostrar. */
export function EveOverlayPanel({ state, onClose, onMarketClose }: { state: EveOverlayState; onClose: () => void; onMarketClose: () => void }) {
  const t = useT();
  const focused = useEditing();
  const editing = focused && !state.market;
  const { route, intel, speakers } = state;
  const threats = route ? [...new Set(route.gates.map((gate) => gate.system))].join(", ") : "";
  const camped = route?.gates.some((gate) => gate.camped) === true;

  return (
    <div className={hudStyle.root}>
      {editing ? (
        <div className="fixed inset-0 bg-black/50 bg-[linear-gradient(rgb(255_255_255/0.08)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.08)_1px,transparent_1px)] bg-[size:40px_40px]" />
      ) : null}

      <Hud hud="route" editing={editing} placeholder={t("eve.overlayNoRoute")}>
        {route ? (
          <>
            <p className="truncate font-bold text-ink-100">{route.stops.join(" → ")}</p>
            {!route.live ? <p className="text-warning-400">{t("eve.notLive")}</p> : null}
            {threats ? (
              <p className={clsx("font-bold", camped ? "text-danger-400" : "text-warning-400")}>{t("eve.routeCamped", { count: route.jumps, systems: threats })}</p>
            ) : route.live ? (
              <p>{t("eve.routeClear", { count: route.jumps })}</p>
            ) : null}
            {route.gates.map((gate, index) => (
              <p key={index} className={gate.camped ? "text-danger-400" : "text-warning-400"}>
                {gate.system} {eveSecurity(gate.security)} → {gate.to}: {gate.kills}
              </p>
            ))}
          </>
        ) : null}
      </Hud>

      <Hud hud="intel" editing={editing} placeholder={t("eve.hudIntelEmpty")}>
        {intel.length > 0
          ? intel.map((report) => (
              <p key={report.id} className="truncate font-bold text-danger-400">
                {t("eve.intelReport", { system: report.system, jumps: report.jumps })} <span className="font-normal">{report.text}</span>
              </p>
            ))
          : null}
      </Hud>

      <Hud hud="voice" editing={editing} placeholder={t("eve.hudVoiceEmpty")}>
        {speakers.length > 0 ? <p className="truncate text-success-400">{t("eve.overlaySpeaking", { names: speakers.join(", ") })}</p> : null}
      </Hud>

      <LocalHud local={state.local} editing={editing} />

      {state.market ? <MarketWindow onClose={onMarketClose} /> : null}

      {hasOverlayButton() ? <EditButton editing={editing} /> : null}

      {editing ? (
        <aside aria-label={t("eve.layoutTitle")} className="fixed inset-y-6 right-6 flex w-80 flex-col gap-2 self-start overflow-y-auto rounded-panel border border-line-strong bg-base-900 p-4" style={{ borderTopColor: "var(--color-accent-500)" }}>
          <h1 className="text-sm font-bold text-ink-100">{t("eve.layoutTitle")}</h1>
          <EveOverlayControls />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={onClose}>
              {t("eve.overlayClose")}
            </Button>
            {hasOverlayButton() ? (
              <Button size="sm" className="flex-1" onClick={() => tellOverlayApp({ done: true })}>
                {t("eve.layoutDone")}
              </Button>
            ) : null}
          </div>
          <OverlayShortcutRows ids={hasOverlayButton() ? ["edit", "hide"] : ["edit"]} />
        </aside>
      ) : null}
    </div>
  );
}

/** O mercado sobre o jogo: some ao voltar para ele. */
function MarketWindow({ onClose }: { onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const leave = () => close.current();
    window.addEventListener("blur", leave);
    return () => window.removeEventListener("blur", leave);
  }, []);
  return (
    <div className="fixed inset-0 m-auto flex h-[85vh] w-[min(1100px,90vw)] overflow-hidden rounded-panel border border-line-strong bg-base-950">
      <EveMarketView />
    </div>
  );
}

/** Linhas por coluna: cabe numa tela de 1080. */
const LOCAL_ROWS = 45;

const LOCAL_MESSAGE = { idle: "eve.scanNothing", pending: "eve.scanPending", error: "eve.localFailed", success: "eve.localEmpty" } as const;

/** Ameaças mostradas no modo compacto; o resto vira um número. */
const MAX_THREATS = 12;

/** O sonar do Local (ThreatScan): só as ameaças ou, detalhado, todos com aliança e perigo. */
function LocalHud({ local, editing }: { local: EveLocalResult | null; editing: boolean }) {
  const t = useT();
  const pilots = local?.pilots ?? [];
  const { threats, missing } = scanSummary(pilots);
  const detailed = local?.detailed === true;
  const shown = detailed ? pilots : threats.slice(0, MAX_THREATS);
  const columns = Math.max(1, Math.ceil(shown.length / LOCAL_ROWS));
  return (
    <Hud hud="local" editing={editing} placeholder={t("eve.hudLocalEmpty")} width={EVE_HUD_WIDTH.local * columns * (detailed ? 2 : 1)} leaving={local?.leaving}>
      {local && pilots.length === 0 ? <p>{t(LOCAL_MESSAGE[local.status])}</p> : null}
      {pilots.length > 0 ? (
        <p className={clsx("font-bold", threats.length > 0 ? THREAT_COLOR[threats[0]!.threat] : missing > 0 ? "text-ink-100" : "text-success-400")}>
          {threats.length > 0 ? t("eve.scanThreats", { count: threats.length, total: pilots.length }) : missing > 0 ? t("eve.scanPending") : t("eve.scanClear", { total: pilots.length })}
        </p>
      ) : null}
      {shown.length > 0 ? (
        <ul
          className="grid grid-flow-col gap-x-3"
          style={{ gridTemplateRows: `repeat(${Math.min(shown.length, LOCAL_ROWS)}, auto)`, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {shown.map((pilot) => (
            <li key={pilot.id} className={clsx("flex min-w-0 gap-2 leading-5 font-medium", THREAT_COLOR[pilot.threat])}>
              <span className="min-w-0 flex-1 truncate">
                {pilot.name} <span className="font-normal text-ink-400">{pilot.note}</span>
              </span>
              {detailed ? (
                <>
                  <span className="w-28 shrink-0 truncate font-normal text-ink-400">{pilot.alliance ?? pilot.corporation}</span>
                  <span className="w-8 shrink-0 text-right">{pilot.stats?.danger ?? "—"}</span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!detailed && threats.length > shown.length ? <p className="text-ink-300">+{threats.length - shown.length}</p> : null}
      {missing > 0 ? <p className="text-ink-400">{t("eve.scanMissing", { count: missing })}</p> : null}
    </Hud>
  );
}

function Hud({ hud, editing, placeholder, width = EVE_HUD_WIDTH[hud], leaving, children }: { hud: EveHud; editing: boolean; placeholder: string; width?: number; leaving?: boolean; children: ReactNode }) {
  const t = useT();
  const layout = useEveOverlayLayout((store) => store.huds[hud]);
  // Vazio não aparece no jogo, só no editor.
  const empty = Children.toArray(children).length === 0;
  if (!layout.visible || (empty && !editing)) return null;
  return (
    <section
      aria-label={t(HUD_NAMES[hud])}
      onPointerDown={editing ? (event) => dragHud(event, hud) : undefined}
      style={{ ...placeHud(layout, layout.scale / 100), width, backgroundColor: `color-mix(in srgb, var(--color-base-950) ${layout.opacity}%, transparent)` }}
      className={clsx(
        hudStyle.panel,
        "fixed flex touch-none flex-col gap-1 rounded-panel border px-3 py-2 text-xs text-ink-200 transition-opacity duration-1000 select-none starting:opacity-0",
        leaving && !editing && "opacity-0",
        editing ? "border-dashed border-brand-500" : "border-line",
        editing && !layout.locked && "cursor-move",
      )}
    >
      <p className="text-[10px] font-semibold tracking-widest text-ink-500 uppercase">{t(HUD_NAMES[hud])}</p>
      {empty ? <p className="text-ink-400">{placeholder}</p> : children}
      {editing && !layout.locked ? <ResizeHandle left={layout.x > 0.5} /> : null}
    </section>
  );
}

function ResizeHandle({ left }: { left: boolean }) {
  return (
    <span
      data-resize={left ? "left" : "right"}
      className={clsx("absolute -bottom-1.5 size-4 border-b-2 border-accent-400", left ? "-left-1.5 cursor-nesw-resize border-l-2" : "-right-1.5 cursor-nwse-resize border-r-2")}
    />
  );
}

/** O botão que abre o editor no jogo. O clique é do app, que precisa saber onde ele está: esta janela deixa tudo passar. */
function EditButton({ editing }: { editing: boolean }) {
  const t = useT();
  const layout = useEveOverlayLayout((store) => store.huds.button);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tell = () => {
      const rect = editing ? undefined : ref.current?.getBoundingClientRect();
      tellOverlayApp({ button: rect ? [rect.x, rect.y, rect.width, rect.height] : null });
    };
    tell();
    window.addEventListener("resize", tell);
    return () => window.removeEventListener("resize", tell);
  }, [editing, layout]);
  return layout.visible ? (
    <div
      ref={ref}
      title={t("eve.hudButton")}
      onPointerDown={editing ? (event) => dragHud(event, "button") : undefined}
      style={{ ...placeHud(layout, layout.scale / 100), width: EVE_HUD_WIDTH.button, opacity: layout.opacity / 100 }}
      className={clsx(
        "fixed flex aspect-square touch-none items-center justify-center rounded-lg border bg-base-950 text-ink-100 select-none",
        editing ? "border-dashed border-brand-500" : "border-line-strong",
        editing && !layout.locked && "cursor-move",
      )}
    >
      <LayoutIcon size={20} />
      {editing && !layout.locked ? <ResizeHandle left={layout.x > 0.5} /> : null}
    </div>
  ) : null;
}
