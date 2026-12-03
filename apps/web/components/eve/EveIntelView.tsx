"use client";

import { useEffect, useState } from "react";
import { EveOverlayToggle } from "@/components/eve/EveOverlayToggle";
import { EveSystemInput } from "@/components/eve/EveSystemInput";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api";
import { desktopEveLogFolder, desktopEveLogs } from "@/lib/desktop-bridge";
import { desktopPermission, requestDesktopPermission } from "@/lib/desktop-notifications";
import { useEveIntel } from "@/lib/eve-intel";
import { formatRelativeTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useEveNearby } from "@/lib/queries-eve";

/** Alertas de intel do EVE (ADR 0080): os canais vigiados, a distância e os avisos recentes. Quem lê é o EveIntelWatch. */
export function EveIntelView() {
  const t = useT();
  const { channels, maxJumps, manualSystem, found, available, system, reports, configure } = useEveIntel();
  const [inApp, setInApp] = useState<boolean | null>(null);
  useEffect(() => setInApp(desktopEveLogs() !== null), []);
  const [folder, setFolder] = useState("");
  useEffect(() => void desktopEveLogFolder()?.().then(setFolder), []);
  const [typed, setTyped] = useState(manualSystem);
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
            <EveOverlayToggle />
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

            <section className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-ink-100">{t("eve.intelReports")}</h2>
              {reports.length === 0 ? <p className="text-sm text-ink-400">{t("eve.intelReportsEmpty")}</p> : null}
              <ul className="flex flex-col gap-2">
                {reports.map((report) => (
                  <li key={report.id} className="rounded-[14px] border border-line-strong bg-base-850 px-4 py-2 text-sm text-ink-200">
                    <span className="font-semibold text-danger-400">{t("eve.intelReport", { system: report.system, jumps: report.jumps })}</span>{" "}
                    <span className="text-xs text-ink-500">
                      {report.speaker} · {formatRelativeTime(new Date(report.at).toISOString())}
                    </span>
                    <p className="break-words">{report.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
