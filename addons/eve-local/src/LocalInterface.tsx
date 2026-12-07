import { AddonShortcutRows } from "@shared/components/AddonShortcutRows";
import { useT } from "@shared/i18n";
import { hasReportShortcut } from "@shared/lib/app-features";
import type { EveDscanRow } from "@shared/lib/eve-dscan";
import { useEveLocalNames } from "@shared/lib/eve-threat";
import { useFromBackground } from "@shared/lib/page-messages";
import { useEffect } from "react";
import { EveLocalView } from "./EveLocalView";
import { EveScanSettings } from "./EveScanSettings";
import { SCAN_MESSAGE } from "./local-messages";
import { useScanFromGame } from "./scan-from-game";

/** A interface do ThreatScan: colar o Local, o histórico, as marcas e o painel sobre o jogo (jeito e atalhos). */
export function LocalInterface() {
  const t = useT();
  const scan = useFromBackground<{ names: string[]; dscan: EveDscanRow[] | null } | null>(SCAN_MESSAGE, null);
  useEffect(() => {
    if (!scan || (scan.names.length === 0 && !scan.dscan)) return;
    useScanFromGame.setState({ fromGame: true });
    const { setNames, setDscan } = useEveLocalNames.getState();
    if (scan.dscan) setDscan(scan.dscan);
    else setNames(scan.names);
  }, [scan]);

  return (
    <div className="h-full overflow-y-auto">
      <EveLocalView
        footer={
          <>
            <EveScanSettings />
            <div className="flex max-w-md flex-col gap-2">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.shortcutsTitle")}</h2>
              {/* O atalho do aviso à sala pede o app 1.0.12: antes dele, fica de fora. */}
              <AddonShortcutRows ids={hasReportShortcut() ? undefined : ["scan"]} />
            </div>
          </>
        }
      />
    </div>
  );
}
