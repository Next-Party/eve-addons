import { useEffect, useState } from "react";
import { ApiError } from "@shared/host/api";
import { desktopEveLogFolder, desktopEveLogs } from "@shared/host/desktop";
import { desktopPermission, requestDesktopPermission } from "@shared/host/notify";
import { useT } from "@shared/i18n";
import { useEveIntel } from "@shared/lib/eve-intel";
import { hasFleetAlerts } from "@shared/lib/app-features";
import { formatRelativeTime } from "@shared/lib/format";
import { useEveNearby } from "@shared/lib/queries-eve";
import { Button } from "@shared/ui/Button";
import { CloseIcon } from "@shared/ui/icons";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";
import { ToggleRow } from "@shared/ui/ToggleRow";
import { EveSystemInput } from "@shared/components/EveSystemInput";
import { OverlayShortcutRows } from "@shared/components/OverlayShortcutRows";
import { FLEET_ALERTS, type FleetAlert, NoTargetsError, useFleetAlert } from "@shared/components/use-fleet-alert";

/** Alertas de intel do EVE (ADR 0080): os canais vigiados, a distância e os avisos recentes. Quem lê é a página de fundo (EveIntelWatch). */
export function EveIntelView() {
  const t = useT();
  const { channels, maxJumps, manualSystem, muted, found, available, system, reports, configure } = useEveIntel();
  const [inApp, setInApp] = useState<boolean | null>(null);
  useEffect(() => setInApp(desktopEveLogs() !== null), []);
  const [folder, setFolder] = useState("");
  useEffect(() => void desktopEveLogFolder()?.().then(setFolder), []);
  const [typed, setTyped] = useState(manualSystem);
  const [quiet, setQuiet] = useState("");
  const nearby = useEveNearby(system ?? (manualSystem || null));
  // O canal escolhido continua na lista, mesmo sem log hoje.
  const choices = [...new Set([...available, ...channels])].sort();

  function toggle(channel: string) {
    if (desktopPermission() === "default") void requestDesktopPermission();
    configure({ channels: channels.includes(channel) ? channels.filter((item) => item !== channel) : [...channels, channel] });
  }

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

            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.intelWhere")}</h2>
              {system ? (
                <p className="text-sm text-ink-200">{t("eve.intelSystem", { system })}</p>
              ) : (
                <form
                  className="flex flex-wrap items-end gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    configure({ manualSystem: typed.trim() });
                  }}
                >
                  <EveSystemInput label={t("eve.intelManual")} value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Jita" />
                  <Button type="submit" variant="secondary">
                    {t("eve.intelUse")}
                  </Button>
                </form>
              )}
              {nearby.isError ? <Notice tone="error">{nearby.error instanceof ApiError ? nearby.error.message : t("eve.intelNearbyFailed")}</Notice> : null}
              <label className="flex items-center gap-3 text-sm text-ink-300">
                {t("eve.intelJumps", { count: maxJumps })}
                <input type="range" min={0} max={10} value={maxJumps} onChange={(event) => configure({ maxJumps: Number(event.target.value) })} className="w-48 accent-brand-500" />
              </label>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.intelChannels")}</h2>
              {choices.length === 0 ? <p className="text-sm text-ink-400">{t("eve.intelChannelsEmpty")}</p> : null}
              <div className="flex flex-wrap gap-2">
                {choices.map((channel) => (
                  <Button key={channel} size="sm" variant={channels.includes(channel) ? "primary" : "secondary"} aria-pressed={channels.includes(channel)} onClick={() => toggle(channel)}>
                    {channel}
                  </Button>
                ))}
              </div>
            </section>

            <FleetAlerts />


            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.intelMuted")}</h2>
              <p className="text-sm text-ink-500">{t("eve.intelMutedLead")}</p>
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (quiet.trim()) configure({ muted: [...new Set([...muted, quiet.trim()])] });
                  setQuiet("");
                }}
              >
                <EveSystemInput label={t("eve.intelMutedSystem")} value={quiet} onChange={(event) => setQuiet(event.target.value)} placeholder="Jita" />
                <Button type="submit" variant="secondary">
                  {t("eve.intelMute")}
                </Button>
              </form>
              <div className="flex flex-wrap gap-2">
                {muted.map((name) => (
                  <Button key={name} size="sm" variant="secondary" aria-label={t("eve.intelUnmute", { system: name })} title={t("eve.intelUnmute", { system: name })} onClick={() => configure({ muted: muted.filter((other) => other !== name) })}>
                    {name} <CloseIcon size={12} />
                  </Button>
                ))}
              </div>
            </section>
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
      {hasFleetAlerts() ? (
        <>
          <ToggleRow label={t("eve.attackedToggle")} description={t("eve.attackedDescription")} checked={settings.attacked} onChange={(attacked) => settings.configure({ attacked })} />
          <ToggleRow label={t("eve.depletedToggle")} description={t("eve.depletedDescription")} checked={settings.depleted} onChange={(depleted) => settings.configure({ depleted })} />
        </>
      ) : null}
    </section>
  );
}
