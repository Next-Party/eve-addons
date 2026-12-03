"use client";

import type { KeyboardEvent } from "react";
import { EveOverlayControls, HUD_NAMES } from "@/components/eve/EveOverlayControls";
import { OverlayShortcutRows } from "@/components/eve/OverlayShortcutRows";
import { dragHud, EVE_HUD_WIDTH, EVE_HUDS, type EveHud, hasOverlayButton, placeHud, useEveOverlayLayout } from "@/lib/eve-overlay-layout";
import { useT } from "@/lib/i18n";

const STEP = 0.02;
const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
};

/** A tela do jogo em miniatura: cada HUD do EVE no seu lugar, para arrastar sem o jogo aberto (ADR 0080). */
export function EveOverlayEditor() {
  const t = useT();
  const { huds, change } = useEveOverlayLayout();
  const button = hasOverlayButton();
  // Aba ainda escondida informa uma tela de tamanho zero.
  const { width, height } = window.screen.width ? window.screen : { width: 1920, height: 1080 };

  function nudge(event: KeyboardEvent, hud: EveHud) {
    const arrow = ARROWS[event.key];
    if (!arrow || huds[hud].locked) return;
    event.preventDefault();
    change(hud, { x: huds[hud].x + arrow.x, y: huds[hud].y + arrow.y });
  }

  return (
    <section className="flex flex-col gap-3 rounded-[10px] bg-base-850 px-4 py-3">
      <p className="text-sm font-bold text-ink-100">{t("eve.layoutTitle")}</p>
      <div
        className="relative w-full overflow-hidden rounded-lg border border-line-strong bg-base-950 bg-[linear-gradient(var(--color-base-800)_1px,transparent_1px),linear-gradient(90deg,var(--color-base-800)_1px,transparent_1px)] bg-[size:5%_10%]"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {EVE_HUDS.filter((hud) => huds[hud].visible && (hud !== "button" || button)).map((hud) => (
          <div
            key={hud}
            role="group"
            tabIndex={0}
            aria-label={t("eve.layoutPanel", { name: t(HUD_NAMES[hud]) })}
            onPointerDown={(event) => dragHud(event, hud)}
            onKeyDown={(event) => nudge(event, hud)}
            className={`absolute flex touch-none items-center justify-center overflow-hidden border border-dashed border-brand-500 bg-base-800 text-[10px] leading-none font-bold text-ink-100 select-none ${hud === "button" ? "aspect-square" : "aspect-[4/1]"} ${huds[hud].locked ? "opacity-60" : "cursor-move"}`}
            style={{ ...placeHud(huds[hud]), width: `${(EVE_HUD_WIDTH[hud] * huds[hud].scale) / width}%` }}
          >
            {hud === "button" ? null : t(HUD_NAMES[hud])}
          </div>
        ))}
      </div>
      <EveOverlayControls />
      <OverlayShortcutRows ids={button ? ["edit", "hide"] : ["edit"]} />
    </section>
  );
}
