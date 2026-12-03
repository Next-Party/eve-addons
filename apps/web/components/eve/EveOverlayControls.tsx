"use client";

import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { LockIcon } from "@/components/ui/icons";
import { Switch } from "@/components/ui/Switch";
import { EVE_HUDS, type EveHud, hasOverlayButton, useEveOverlayLayout } from "@/lib/eve-overlay-layout";
import { type MessageKey, useT } from "@/lib/i18n";

export const HUD_NAMES: Record<EveHud, MessageKey> = {
  route: "eve.hudRoute",
  intel: "eve.hudIntel",
  voice: "eve.hudVoice",
  local: "eve.hudLocal",
  button: "eve.hudButton",
};

/** O que mostrar sobre o jogo e como, HUD por HUD. Serve ao editor do site e ao de dentro do jogo. */
export function EveOverlayControls() {
  const t = useT();
  const { huds, change } = useEveOverlayLayout();
  return (
    <ul className="flex flex-col divide-y divide-line">
      {EVE_HUDS.filter((hud) => hud !== "button" || hasOverlayButton()).map((hud) => {
        const { visible, locked, scale, opacity } = huds[hud];
        const name = t(HUD_NAMES[hud]);
        return (
          <li key={hud} className="flex flex-col gap-2 py-2">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-100">{name}</span>
              {visible ? (
                <Button
                  size="icon"
                  variant={locked ? "brand" : "ghost"}
                  aria-pressed={locked}
                  aria-label={t("eve.hudLock", { name })}
                  title={t("eve.hudLock", { name })}
                  onClick={() => change(hud, { locked: !locked })}
                >
                  <LockIcon size={14} />
                </Button>
              ) : null}
              <Switch checked={visible} label={t("eve.hudShow", { name })} onChange={(next) => change(hud, { visible: next })} />
            </div>
            {visible ? (
              <div className="grid grid-cols-2 gap-3">
                <Percent label={t("eve.layoutScale")} value={scale} min={60} max={200} disabled={locked} onChange={(value) => change(hud, { scale: value })} />
                <Percent label={t("eve.layoutOpacity")} value={opacity} min={10} max={100} onChange={(value) => change(hud, { opacity: value })} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Percent({ label, value, min, max, disabled, onChange }: { label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs text-ink-400">{`${label}: ${value}%`}</label>
      <input id={id} type="range" min={min} max={max} step={5} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-brand-500" />
    </div>
  );
}
