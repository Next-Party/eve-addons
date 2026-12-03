"use client";

import { type FormEvent, useState } from "react";
import { EveLocalSettings } from "@/components/eve/EveLocalSettings";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api";
import { parsePilots } from "@/lib/eve-intel";
import { rankPilots, THREAT_COLOR, useEveScanSettings } from "@/lib/eve-threat";
import { useT } from "@/lib/i18n";
import { evePortraitUrl, useEveLocalStats, useScanEveLocal } from "@/lib/queries-eve";

/** Quem está no Local (ADR 0080): cola a lista do jogo e vê corporação, aliança e o PvP de cada um, os perigosos primeiro. */
export function EveLocalView() {
  const t = useT();
  const [text, setText] = useState("");
  const scan = useScanEveLocal();
  const pilots = scan.data ?? [];
  const stats = useEveLocalStats(pilots.map((pilot) => pilot.id));
  const sorted = rankPilots(pilots, stats, useEveScanSettings((state) => state.marks));

  function submit(event: FormEvent) {
    event.preventDefault();
    scan.mutate(parsePilots(text));
  }

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.localTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.localLead")}</p>
        </header>
        <form onSubmit={submit} className="flex flex-col items-start gap-3">
          <textarea
            aria-label={t("eve.localPaste")}
            placeholder={t("eve.localPaste")}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={5}
            required
            className="w-full rounded-[10px] border border-line-strong bg-base-900 px-3 py-2 text-sm text-ink-100 placeholder:text-ink-600"
          />
          <Button type="submit" loading={scan.isPending}>
            {t("eve.localScan")}
          </Button>
        </form>
        {scan.isError ? <Notice tone="error">{scan.error instanceof ApiError ? scan.error.message : t("eve.localFailed")}</Notice> : null}
        {scan.isSuccess && pilots.length === 0 ? <Notice>{t("eve.localEmpty")}</Notice> : null}
        {pilots.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t("eve.localPilot")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.corporation")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.alliance")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.localDanger")}</th>
                  <th className="py-2 font-semibold">{t("eve.localKills")}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((pilot) => {
                  const pvp = pilot.stats;
                  return (
                    <tr key={pilot.id} className="border-t border-line">
                      <td className="py-2 pr-3">
                        <a href={`https://zkillboard.com/character/${pilot.id}/`} target="_blank" rel="noreferrer" className={`flex items-center gap-2 font-medium hover:underline ${THREAT_COLOR[pilot.threat]}`}>
                          <Avatar name={pilot.name} src={evePortraitUrl(pilot.id)} id={String(pilot.id)} size={28} shape="square" />
                          {pilot.name}
                        </a>
                        {pilot.note ? <p className="mt-1 text-xs text-ink-400">{pilot.note}</p> : null}
                      </td>
                      <td className="py-2 pr-3 text-ink-300">{pilot.corporation ?? "—"}</td>
                      <td className="py-2 pr-3 text-ink-300">{pilot.alliance ?? "—"}</td>
                      <td className={`py-2 pr-3 ${THREAT_COLOR[pilot.threat]}`}>
                        {pvp ? (pvp.danger === null ? "—" : `${pvp.danger}%`) : "…"}
                      </td>
                      <td className="py-2 text-ink-300">{pvp ? `${pvp.kills} / ${pvp.losses}` : "…"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        <EveLocalSettings pilots={pilots} />
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
