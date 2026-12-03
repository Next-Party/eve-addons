"use client";

import { useEffect, useId, useState } from "react";
import { EveMarks } from "@/components/eve/EveMarks";
import { OverlayShortcutRows } from "@/components/eve/OverlayShortcutRows";
import { ToggleRow } from "@/components/ui/ToggleRow";
import { desktopEveScan } from "@/lib/desktop-bridge";
import { SCAN_SECONDS, useEveScanSettings } from "@/lib/eve-threat";
import { useT } from "@/lib/i18n";
import type { EvePilot } from "@/lib/queries-eve";

const SELECT = "h-11 rounded-[10px] border border-line-strong bg-base-950 px-3 text-sm text-ink-100";

/** Quem a pessoa marcou e, no app de Windows, o atalho e o painel sobre o jogo. `pilots` sugere os nomes. */
export function EveLocalSettings({ pilots }: { pilots: readonly EvePilot[] }) {
  const t = useT();
  const { detailed, seconds, auto, change } = useEveScanSettings();
  const secondsId = useId();
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(desktopEveScan() !== null), []);

  return (
    <>
      <EveMarks pilots={pilots} />

      {inApp ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.scanTitle")}</h2>
          <p className="text-sm text-ink-500">{t("eve.scanLead")}</p>
          <ToggleRow label={t("eve.scanAuto")} description={t("eve.scanAutoHint")} checked={auto} onChange={(next) => change({ auto: next })} />
          <OverlayShortcutRows ids={["scan"]} />
          <ToggleRow label={t("eve.scanDetailed")} description={t("eve.scanDetailedHint")} checked={detailed} onChange={(next) => change({ detailed: next })} />
          <div className="flex items-center gap-3 text-sm text-ink-200">
            <label htmlFor={secondsId}>{t("eve.scanSeconds")}</label>
            <select id={secondsId} value={seconds} onChange={(event) => change({ seconds: Number(event.target.value) })} className={SELECT}>
              {SCAN_SECONDS.map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? t("eve.scanForever") : t("eve.scanFor", { count: value })}
                </option>
              ))}
            </select>
          </div>
        </section>
      ) : null}
    </>
  );
}
