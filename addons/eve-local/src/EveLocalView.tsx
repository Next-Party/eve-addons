import { type FormEvent, Fragment, type ReactNode, useEffect, useMemo, useState } from "react";
import { ApiError } from "@shared/host/api";
import { useT } from "@shared/i18n";
import { countShips, type EveDscanClass, parseDscan } from "@shared/lib/eve-dscan";
import { parsePilots } from "@shared/lib/eve-intel";
import { useEveScanHistory, useRecordScan } from "./eve-scan-history";
import { rankPilots, SCAN_PAGES, scanSummary, THREAT_COLOR, useEveLocalNames } from "@shared/lib/eve-threat";
import { formatFullDateTime } from "@shared/lib/format";
import { evePortraitUrl, useEveLocal, useEveMarks } from "@shared/lib/queries-eve";
import { useEveShips } from "@shared/lib/queries-eve-tools";
import { Avatar } from "@shared/ui/Avatar";
import { Button } from "@shared/ui/Button";
import { Notice } from "@shared/ui/Notice";
import { Pagination, usePagination } from "@shared/ui/Pagination";
import { EveMarks } from "./EveMarks";
import { EvePilotDetails } from "./EvePilotDetails";
import { EveScanHistory } from "./EveScanHistory";
import { useScanFromGame } from "./scan-from-game";

/**
 * Quem está no Local (ADR 0080): cola a lista do jogo e vê corporação, aliança e o PvP de cada um, os perigosos primeiro.
 * `footer`: as opções e os atalhos do addon, antes do crédito (que fecha a página).
 */
export function EveLocalView({ footer }: { footer?: ReactNode } = {}) {
  const t = useT();
  const { names, dscan, setNames, setDscan } = useEveLocalNames();
  const ships = useEveShips(dscan !== null);
  const [text, setText] = useState("");
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const opened = useEveScanHistory((state) => state.scans.find((scan) => scan.at === openedAt));
  // Os copiados no jogo aparecem aqui também.
  useEffect(() => {
    setOpenedAt(null);
    if (names.length > 0) setText(names.join("\n"));
  }, [names]);
  const { pilots, stats, status, error, refetch } = useEveLocal(names);
  const marks = useEveMarks();
  const [details, setDetails] = useState<number | null>(null);
  const sorted = useMemo(() => rankPilots(pilots, stats, marks), [pilots, stats, marks]);
  // A análise copiada no jogo já foi gravada pela página de fundo.
  const fromGame = useScanFromGame((state) => state.fromGame);
  useRecordScan(fromGame ? [] : names, fromGame ? [] : sorted);
  const { pageRows, pager } = usePagination(opened?.pilots ?? sorted, opened?.at ?? names, SCAN_PAGES);
  const noStats = opened ? "—" : "…";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "error") void refetch();
    const rows = parseDscan(text);
    setOpenedAt(null);
    useScanFromGame.setState({ fromGame: false });
    if (rows) setDscan(rows);
    else setNames(parsePilots(text));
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
          <Button type="submit" loading={status === "pending"}>
            {t("eve.localScan")}
          </Button>
        </form>
        {opened ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink-100">
              {formatFullDateTime(new Date(opened.at).toISOString())}
              {opened.system ? ` · ${opened.system}` : ""}
            </h2>
            <Button size="sm" variant="ghost" onClick={() => setOpenedAt(null)}>
              {t("eve.historyClose")}
            </Button>
          </div>
        ) : null}
        {status === "error" ? <Notice tone="error">{error instanceof ApiError ? error.message : t("eve.localFailed")}</Notice> : null}
        {status === "success" && pilots.length === 0 ? <Notice>{t("eve.localEmpty")}</Notice> : null}
        {dscan && !opened && ships.isError ? <Notice tone="error">{t("eve.dscanFailed")}</Notice> : null}
        {dscan && !opened && ships.data ? <Dscan classes={countShips(dscan, ships.data)} /> : null}
        {sorted.length > 0 && !opened ? <ScanSummaryLine pilots={sorted} /> : null}
        {pageRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t("eve.localPilot")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.corporation")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.alliance")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.localShips")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("eve.localDanger")}</th>
                  <th className="py-2 font-semibold">{t("eve.localKills")}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((pilot) => {
                  const pvp = pilot.stats;
                  return (
                    <Fragment key={pilot.id}>
                      <tr className="border-t border-line">
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            aria-expanded={details === pilot.id}
                            onClick={() => setDetails(details === pilot.id ? null : pilot.id)}
                            className={`flex items-center gap-2 text-left font-medium hover:underline ${THREAT_COLOR[pilot.threat]}`}
                          >
                            <Avatar name={pilot.name} src={evePortraitUrl(pilot.id)} id={String(pilot.id)} size={28} shape="square" />
                            {pilot.name}
                          </button>
                          {pilot.note ? <p className="mt-1 text-xs text-ink-400">{pilot.note}</p> : null}
                        </td>
                        <td className="py-2 pr-3 text-ink-300">{pilot.corporation ?? "—"}</td>
                        <td className="py-2 pr-3 text-ink-300">{pilot.alliance ?? "—"}</td>
                        <td className="py-2 pr-3 text-ink-300">{pvp ? pvp.roles.join(", ") || "—" : noStats}</td>
                        <td className={`py-2 pr-3 ${THREAT_COLOR[pilot.threat]}`}>
                          {pvp ? (pvp.danger === null ? "—" : `${pvp.danger}%`) : noStats}
                        </td>
                        <td className="py-2 text-ink-300">{pvp ? `${pvp.kills} / ${pvp.losses}` : noStats}</td>
                      </tr>
                      {details === pilot.id ? (
                        <tr>
                          <td colSpan={6} className="pb-3 pl-9">
                            <EvePilotDetails id={pilot.id} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            <Pagination {...pager} />
          </div>
        ) : null}
        <EveScanHistory opened={opened?.at ?? null} onOpen={setOpenedAt} />
        <EveMarks pilots={pilots} />
        {footer}
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

/** As naves do D-scan colado, por classe. */
function Dscan({ classes }: { classes: EveDscanClass[] }) {
  const t = useT();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.dscanShips", { count: classes.reduce((sum, { count }) => sum + count, 0) })}</h2>
      {classes.length > 0 ? (
        <ul className="divide-y divide-line rounded-[14px] border border-line-strong bg-base-850 text-sm">
          {classes.map(({ name, count, ships }) => (
            <li key={name} className="flex flex-wrap gap-x-4 px-4 py-2">
              <span className="w-8 text-right font-semibold text-ink-100">{count}</span>
              <span className="w-44 font-medium text-ink-100">{name}</span>
              <span className="min-w-0 flex-1 text-ink-400">{ships.map(([type, total]) => `${total} ${type}`).join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** O resumo antes da tabela: quantas ameaças entre quantos pilotos, na cor da pior. */
function ScanSummaryLine({ pilots }: { pilots: Parameters<typeof scanSummary>[0] }) {
  const t = useT();
  const { threats } = scanSummary(pilots);
  return threats.length > 0 ? (
    <p className={`text-sm font-bold ${THREAT_COLOR[threats[0]!.threat]}`}>{t("eve.scanThreats", { count: threats.length, total: pilots.length })}</p>
  ) : (
    <p className="text-sm font-bold text-ink-200">{t("eve.scanClear", { total: pilots.length })}</p>
  );
}
