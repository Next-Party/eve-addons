import { useT } from "@shared/i18n";
import { useEveScanHistory } from "./eve-scan-history";
import { SCAN_PAGES, scanSummary } from "@shared/lib/eve-threat";
import { formatRelativeTime } from "@shared/lib/format";
import { Button } from "@shared/ui/Button";
import { Pagination, usePagination } from "@shared/ui/Pagination";

/** As análises anteriores do ThreatScan; a aberta (`opened` é o `at` dela) aparece na lista de cima. */
export function EveScanHistory({ opened, onOpen }: { opened: number | null; onOpen: (at: number) => void }) {
  const t = useT();
  const scans = useEveScanHistory((state) => state.scans);
  const { pageRows, pager } = usePagination(scans, undefined, SCAN_PAGES);
  if (scans.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.historyTitle")}</h2>
      <p className="text-sm text-ink-500">{t("eve.historyLead")}</p>
      <div className="overflow-hidden rounded-[14px] border border-line-strong bg-base-850">
        <ul className="divide-y divide-line text-sm">
          {pageRows.map((scan) => {
            const when = formatRelativeTime(new Date(scan.at).toISOString());
            const threats = scanSummary(scan.pilots).threats.length;
            return (
              <li key={scan.at} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 pr-2 pl-4">
                <span className="w-32 text-ink-400">{when}</span>
                <span className={`min-w-0 flex-1 ${threats > 0 ? "text-danger-400" : "text-success-400"}`}>
                  {t("eve.scanThreats", { count: threats, total: scan.pilots.length })}
                  {scan.system ? <span className="text-ink-400"> · {scan.system}</span> : null}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={scan.at === opened}
                  aria-label={`${t("eve.open")}: ${when}`}
                  onClick={(event) => {
                    event.currentTarget.closest("main")?.scrollTo({ top: 0 });
                    onOpen(scan.at);
                  }}
                >
                  {t("eve.open")}
                </Button>
              </li>
            );
          })}
        </ul>
        <Pagination {...pager} />
      </div>
    </section>
  );
}
