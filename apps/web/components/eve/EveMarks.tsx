"use client";

import { type FormEvent, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api";
import { insideDesktopApp } from "@/lib/desktop-bridge";
import { marksFromStandings, marksFromText, marksToText, mergeMarks, THREAT_COLOR, useEveScanSettings } from "@/lib/eve-threat";
import { useT } from "@/lib/i18n";
import { startEveStandings } from "@/lib/oauth-authorize";
import { useConnectionProviders } from "@/lib/queries";
import { type EvePilot, readEveStandings } from "@/lib/queries-eve";
import { connectsOnlyInBrowser } from "@/lib/social-login";

const FIELD = "rounded-[10px] border border-line-strong bg-base-950 px-3 text-sm text-ink-100";

/** Jogadores, corporações e alianças marcados: à mão, colados de outra pessoa ou pelos standings do jogo. */
export function EveMarks({ pilots }: { pilots: readonly EvePilot[] }) {
  const t = useT();
  const { marks, change } = useEveScanSettings();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [level, setLevel] = useState<"high" | "safe">("high");
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const listId = useId();
  const levelId = useId();
  const hasLogin = useConnectionProviders().data?.some((provider) => provider.provider === "Eve" && provider.available) === true;

  function merge(added: ReturnType<typeof marksFromText>) {
    // Do store: a volta do EVE chega antes de a tela ter o valor novo.
    const current = useEveScanSettings.getState();
    current.change({ marks: mergeMarks(current.marks, added) });
    setMessage({ tone: added.length > 0 ? "info" : "error", text: t(added.length > 0 ? "eve.marksImported" : "eve.marksNone", { count: added.length }) });
  }

  // A volta da autorização do EVE: os standings esperam no servidor por alguns minutos.
  useEffect(() => {
    const url = new URL(window.location.href);
    const status = url.searchParams.get("standings");
    if (!status) return;
    url.searchParams.delete("standings");
    window.history.replaceState(null, "", url.pathname + url.search);
    const failed = () => setMessage({ tone: "error", text: t("eve.standingsFailed") });
    if (status === "ok") readEveStandings().then((standings) => merge(marksFromStandings(standings)), failed);
    else failed();
    // Só na volta: é uma página nova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    change({ marks: mergeMarks(marks, [{ name: name.trim(), level, note: note.trim() }]) });
    setName("");
    setNote("");
  }

  async function standings() {
    setMessage(null);
    try {
      window.location.href = (await startEveStandings()).authorizationUrl;
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof ApiError ? error.message : t("eve.standingsFailed") });
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.marksTitle")}</h2>
      <p className="text-sm text-ink-500">{t("eve.marksLead")}</p>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <Input label={t("eve.marksName")} value={name} onChange={(event) => setName(event.target.value)} list={listId} required maxLength={64} containerClassName="w-56" />
        <datalist id={listId}>
          {[...new Set(pilots.flatMap((pilot) => [pilot.name, pilot.corporation, pilot.alliance]))].map((option) => (option ? <option key={option} value={option} /> : null))}
        </datalist>
        <Input label={t("eve.marksNote")} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("eve.marksNoteExample")} maxLength={80} containerClassName="w-56" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={levelId} className="text-xs font-bold text-ink-300">
            {t("eve.marksLevel")}
          </label>
          <select id={levelId} value={level} onChange={(event) => setLevel(event.target.value === "safe" ? "safe" : "high")} className={`${FIELD} h-11`}>
            <option value="high">{t("eve.threatHigh")}</option>
            <option value="safe">{t("eve.threatSafe")}</option>
          </select>
        </div>
        <Button type="submit" variant="secondary">
          {t("eve.marksAdd")}
        </Button>
      </form>

      {marks.length > 0 ? (
        <ul className="flex max-h-64 flex-col divide-y divide-line overflow-y-auto rounded-[14px] border border-line-strong bg-base-850 text-sm">
          {marks.map((mark) => (
            <li key={mark.name} className="flex items-center gap-3 py-1 pr-1 pl-4">
              <span className={`font-medium ${THREAT_COLOR[mark.level]}`}>{mark.name}</span>
              <span className="min-w-0 flex-1 truncate text-ink-400">{mark.note}</span>
              <span className="text-xs text-ink-500">{t(mark.level === "high" ? "eve.threatHigh" : "eve.threatSafe")}</span>
              <Button size="icon" variant="ghost" aria-label={t("eve.marksRemove", { name: mark.name })} onClick={() => change({ marks: marks.filter((other) => other !== mark) })}>
                <CloseIcon size={14} />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {/* No app antigo o login do EVE sai para o navegador, e a lista ficaria lá. */}
        {hasLogin && !(typeof window !== "undefined" && insideDesktopApp(window) && connectsOnlyInBrowser("eve")) ? (
          <Button size="sm" variant="secondary" onClick={() => void standings()}>
            {t("eve.standingsImport")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          disabled={marks.length === 0}
          onClick={() =>
            navigator.clipboard.writeText(marksToText(marks)).then(
              () => setMessage({ tone: "info", text: t("eve.marksCopied") }),
              () => setMessage({ tone: "error", text: t("eve.marksCopyFailed") }),
            )
          }
        >
          {t("eve.marksExport")}
        </Button>
      </div>
      <details className="text-sm text-ink-300">
        <summary className="cursor-pointer font-medium">{t("eve.marksImport")}</summary>
        <form
          className="mt-2 flex flex-col items-start gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            merge(marksFromText(pasted));
            setPasted("");
          }}
        >
          <textarea
            aria-label={t("eve.marksPaste")}
            placeholder={"- PlayerNoob | CargoScanner\n+ Corp X"}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={4}
            required
            className={`${FIELD} w-full py-2`}
          />
          <Button type="submit" size="sm">
            {t("eve.marksImport")}
          </Button>
        </form>
      </details>
    </section>
  );
}
