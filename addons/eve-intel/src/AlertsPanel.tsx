import { PanelBody } from "@shared/components/PanelBody";
import { useT } from "@shared/i18n";
import { intelAge } from "@shared/lib/eve-intel";
import type { EveIntelPanelReport } from "@shared/lib/eve-watch";
import { usePanelOption, usePanelState } from "@shared/lib/panel";
import { useNow } from "@shared/lib/use-now";
import clsx from "clsx";
import { INTEL_MESSAGE, type IntelLive } from "./intel-live";

/** O painel dos alertas de intel sobre o jogo: os avisos perto, os novos primeiro, com a idade de cada um. */
export function AlertsPanel() {
  const t = useT();
  const live = usePanelState<IntelLive>(INTEL_MESSAGE, (sample) => ({ found: true, available: [], system: null, reports: sample.intel.map((report) => ({ ...report, speaker: "" })) }));
  // Quantos e se o "limpo" aparece: opções do painel no cartão do overlay (o resto fica na interface).
  const count = usePanelOption("count", 3);
  const showClear = usePanelOption("clear", true);
  const shown: EveIntelPanelReport[] = (live?.reports ?? []).filter((report) => showClear || !report.clear).slice(0, count);
  const now = useNow(30_000, shown.length > 0);
  if (shown.length === 0) return null;
  return (
    <PanelBody label={t("eve.hudIntel")}>
      {shown.map((report) => {
        const age = intelAge(report.at, now);
        return (
          <p key={report.id} className={clsx("truncate font-bold", report.clear ? "text-ink-400" : age === null ? "text-danger-400" : "text-warning-400")}>
            {report.jumps === null ? report.system : t("eve.intelReport", { system: report.system, jumps: report.jumps })}{" "}
            <span className="font-normal">{report.clear ? t("eve.intelClear") : report.text}</span>
            {age === null ? null : <span className="font-normal text-ink-400"> · {t("eve.intelAge", { minutes: age })}</span>}
          </p>
        );
      })}
    </PanelBody>
  );
}
