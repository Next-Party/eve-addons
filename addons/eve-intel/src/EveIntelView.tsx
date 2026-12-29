import { useEffect, useState } from "react";
import { ApiError } from "@shared/host/api";
import { desktopEveLogFolder, desktopEveLogs } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { useEveIntel } from "@shared/lib/eve-intel";
import { hasFleetAlerts } from "@shared/lib/app-features";
import { formatRelativeTime } from "@shared/lib/format";
import { useEveNearby } from "@shared/lib/queries-eve";
import { Button } from "@shared/ui/Button";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";
import { EveIntelChannels, EveIntelMuted, EveIntelShipAlerts, EveIntelWhere } from "@shared/components/EveIntelFields";
import { OverlayShortcutRows } from "@shared/components/OverlayShortcutRows";
import { FLEET_ALERTS, type FleetAlert, NoTargetsError, useFleetAlert } from "@shared/components/use-fleet-alert";

/** Alertas de intel do EVE (ADR 0080): os canais vigiados, a distância e os avisos recentes. Quem lê é a página de fundo (EveIntelWatch). */
export function EveIntelView() {
  const t = useT();
  const { manualSystem, found, available, system, reports } = useEveIntel();
  const [inApp, setInApp] = useState<boolean | null>(null);
  useEffect(() => setInApp(desktopEveLogs() !== null), []);
  const [folder, setFolder] = useState("");
  useEffect(() => void desktopEveLogFolder()?.().then(setFolder), []);
  const nearby = useEveNearby(system ?? (manualSystem || null));
  // Com o serviço fora do ar a consulta segue tentando: o motivo aparece já na primeira falha.
  const problem = nearby.error ?? nearby.failureReason;

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.intelTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.intelLead")}</p>
        </header>
        {inApp === false ? <Notice tone="warning">{t("eve.intelNeedsApp")}</Notice> : null}
        {inApp ? (
          <>
            {found === false ? <Notice tone="warning">{t("eve.intelNoLogs")}</Notice> : null}
            {folder ? (
              <div className="flex flex-wrap items-center gap-3 text-sm text-ink-300">
                <span className="min-w-0 flex-1 break-all">
                  {t("eve.intelFolder")} <span className="text-ink-500">{folder}</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => void desktopEveLogFolder()?.(true).then(setFolder)}>
                  {t("eve.intelFolderChange")}
                </Button>
              </div>
            ) : null}

            {/* O que está perto agora vem primeiro; a configuração fica embaixo. Mais perto primeiro, depois o mais novo. */}
            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.intelReports")}</h2>
              {reports.length === 0 ? <p className="text-sm text-ink-400">{t("eve.intelReportsEmpty")}</p> : null}
              <ul className="flex flex-col gap-2">
                {[...reports]
                  .sort((a, b) => (a.jumps ?? 99) - (b.jumps ?? 99) || b.at - a.at)
                  .map((report) => (
                    <li key={report.id} className="flex items-start gap-3 rounded-[14px] border border-line-strong bg-base-850 px-4 py-2 text-sm">
                      <span
                        className={`w-8 shrink-0 text-right text-lg leading-6 font-bold tabular-nums ${report.clear || report.jumps === null ? "text-ink-500" : report.jumps <= 1 ? "text-danger-400" : report.jumps <= 3 ? "text-warning-400" : "text-ink-300"}`}
                      >
                        {report.jumps ?? "—"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p>
                          <span className="font-semibold text-ink-100">{report.system}</span>{" "}
                          {report.jumps === null ? null : <span className="text-xs text-ink-500">{t("eve.intelJumpsAway", { count: report.jumps })}</span>}
                          {report.clear ? <span className="ml-2 rounded bg-base-800 px-1.5 text-xs text-ink-300">{t("eve.intelClear")}</span> : null}
                        </p>
                        <p className="break-words text-xs text-ink-300">{report.text}</p>
                      </div>
                      <span className="shrink-0 text-right text-xs text-ink-500">
                        {formatRelativeTime(new Date(report.at).toISOString())}
                        <br />
                        {report.speaker}
                      </span>
                    </li>
                  ))}
              </ul>
            </section>

            <EveIntelWhere system={system}>
              {problem ? <Notice tone="error">{problem instanceof ApiError ? problem.message : t("eve.intelNearbyFailed")}</Notice> : null}
            </EveIntelWhere>

            <EveIntelChannels available={available} />

            <FleetAlerts />

            <EveIntelMuted />
          </>
        ) : null}
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

const ALERT_FIELDS = {
  help: { field: "helpText", label: "eve.helpLabel", standard: "eve.helpText" },
  suspect: { field: "suspectText", label: "eve.suspectLabel", standard: "eve.suspectText" },
} as const;

/** Os avisos a quem vigia os mesmos canais, com o texto que a pessoa quiser, e os da própria nave. */
function FleetAlerts() {
  const t = useT();
  const settings = useEveIntel();
  const send = useFleetAlert();
  const [result, setResult] = useState<{ alert: FleetAlert; error: string | null } | null>(null);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.fleetTitle")}</h2>
      <p className="text-sm text-ink-500">{t("eve.fleetLead")}</p>
      {FLEET_ALERTS.map((alert) => {
        const { field, label, standard } = ALERT_FIELDS[alert];
        return (
          <div key={alert} className="flex flex-wrap items-end gap-3">
            <Input label={t(label)} value={settings[field]} placeholder={t(standard)} maxLength={120} onChange={(event) => settings.configure({ [field]: event.target.value })} containerClassName="min-w-60 flex-1" />
            <Button
              variant="secondary"
              aria-label={`${t("eve.fleetSend")}: ${t(label)}`}
              onClick={() =>
                void send(alert).then(
                  () => setResult({ alert, error: null }),
                  (error: unknown) => setResult({ alert, error: error instanceof ApiError || error instanceof NoTargetsError ? error.message : t("eve.reportFailed") }),
                )
              }
            >
              {t("eve.fleetSend")}
            </Button>
            {hasFleetAlerts() ? (
              <div className="basis-full">
                <OverlayShortcutRows ids={[alert]} />
              </div>
            ) : null}
          </div>
        );
      })}
      {result ? <Notice tone={result.error ? "error" : undefined}>{result.error ?? t("eve.fleetSent")}</Notice> : null}
      {hasFleetAlerts() ? <EveIntelShipAlerts /> : null}
    </section>
  );
}
