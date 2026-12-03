"use client";

import { type PointerEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/icons";
import { type EveOverlayState, eveSecurity } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";

const POSITION_KEY = "nextparty.eve-overlay.v1";
const WIDTH = 300;

function readPosition(): { x: number; y: number } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(POSITION_KEY) ?? "") as { x: number; y: number };
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) return clamp(saved);
  } catch {
    // Nada salvo: em cima, longe do overview (direita) e do painel do sistema (esquerda).
  }
  return clamp({ x: (window.innerWidth - WIDTH) / 2, y: 24 });
}

/** O cabeçalho sempre alcançável, mesmo depois de trocar de monitor. */
function clamp({ x, y }: { x: number; y: number }) {
  return { x: Math.min(Math.max(0, x), window.innerWidth - WIDTH), y: Math.min(Math.max(0, y), window.innerHeight - 40) };
}

/** O painel do EVE sobre o jogo (ADR 0080): a rota vigiada e quem está falando. Arrasta pelo cabeçalho. */
export function EveOverlayPanel({ state, onClose }: { state: EveOverlayState; onClose: () => void }) {
  const t = useT();
  const [position, setPosition] = useState(readPosition);
  const { route, intel, speakers } = state;
  const camped = route ? [...new Set(route.gates.filter((gate) => gate.camped).map((gate) => gate.system))].join(", ") : "";

  function drag(event: PointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    const header = event.currentTarget;
    const offset = { x: event.clientX - position.x, y: event.clientY - position.y };
    header.setPointerCapture(event.pointerId);
    let next = position;
    header.onpointermove = (move) => setPosition((next = clamp({ x: move.clientX - offset.x, y: move.clientY - offset.y })));
    header.onlostpointercapture = () => {
      header.onpointermove = null;
      try {
        window.localStorage.setItem(POSITION_KEY, JSON.stringify(next));
      } catch {
        // Sem storage: vale só agora.
      }
    };
  }

  return (
    <section style={{ left: position.x, top: position.y, width: WIDTH }} className="fixed overflow-hidden rounded-panel border border-line bg-base-950/80 text-xs text-ink-200">
      <header onPointerDown={drag} className="flex cursor-move touch-none items-center gap-2 px-3 py-1.5 select-none">
        <span className="min-w-0 flex-1 truncate font-bold text-ink-100">{route ? `${route.from} → ${route.to}` : "EVE"}</span>
        <Button size="icon" variant="ghost" aria-label={t("eve.overlayClose")} title={t("eve.overlayClose")} onClick={onClose}>
          <CloseIcon size={14} />
        </Button>
      </header>
      <div className="flex flex-col gap-1 px-3 pb-2">
        {intel.map((report) => (
          <p key={report.id} className="truncate font-bold text-danger-400">
            {t("eve.intelReport", { system: report.system, jumps: report.jumps })} <span className="font-normal">{report.text}</span>
          </p>
        ))}
        {!route && intel.length === 0 ? <p className="text-ink-400">{t("eve.overlayNoRoute")}</p> : null}
        {route && !route.live ? <p className="text-accent-300">{t("eve.notLive")}</p> : null}
        {route && camped ? <p className="font-bold text-danger-400">{t("eve.routeCamped", { count: route.jumps, systems: camped })}</p> : null}
        {route?.live && !camped ? <p>{t("eve.routeClear", { count: route.jumps })}</p> : null}
        {route?.gates.map((gate) => (
          <p key={`${gate.system}>${gate.to}`} className={gate.camped ? "text-danger-400" : "text-accent-300"}>
            {gate.system} {eveSecurity(gate.security)} → {gate.to}: {gate.kills}
          </p>
        ))}
        {speakers.length > 0 ? <p className="truncate text-success-400">{t("eve.overlaySpeaking", { names: speakers.join(", ") })}</p> : null}
        <p className="text-[10px] text-ink-500">{t("addons.overlayHint")}</p>
      </div>
    </section>
  );
}
