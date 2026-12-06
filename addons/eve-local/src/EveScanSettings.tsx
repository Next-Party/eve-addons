import { useId } from "react";
import { desktopEveScan } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { SCAN_SECONDS, useEveScanSettings } from "@shared/lib/eve-threat";
import { ToggleRow } from "@shared/ui/ToggleRow";

const SELECT = "h-11 rounded-[10px] border border-line-strong bg-base-950 px-3 text-sm text-ink-100";

/** O painel do ThreatScan sobre o jogo. */
export function EveScanSettings() {
  const t = useT();
  const { detailed, seconds, change } = useEveScanSettings();
  const secondsId = useId();

  return desktopEveScan() ? (
    <section className="mt-8 flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.scanTitle")}</h2>
      <p className="text-sm text-ink-500">{t("eve.scanLead")}</p>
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
  ) : null;
}
