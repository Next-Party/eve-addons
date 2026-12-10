import { type FormEvent, useEffect, useId, useState } from "react";
import { connectInWindow, connectsOnlyInBrowser, startEveStandings, useCommunities, useConnectionProviders } from "@shared/host/account";
import { ApiError } from "@shared/host/api";
import { insideDesktopApp } from "@shared/host/desktop";
import { useVoiceConnectionStore } from "@shared/host/voice";
import { useT } from "@shared/i18n";
import { type EveMark, marksFromStandings, marksFromText, marksToText, mergeMarks, THREAT_COLOR, useEveScanSettings } from "@shared/lib/eve-threat";
import { type EveGuildMark, type EvePilot, readEveStandings, useChangeEveGuildMarks, useEveGuildMarks } from "@shared/lib/queries-eve";
import { Button } from "@shared/ui/Button";
import { CloseIcon } from "@shared/ui/icons";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";
import { copyText } from "@shared/lib/copy-text";

const FIELD = "rounded-[10px] border border-line-strong bg-base-950 px-3 text-sm text-ink-100";

/** Jogadores, corporações e alianças marcados: à mão, colados de outra pessoa ou pelos standings do jogo. */
export function EveMarks({ pilots }: { pilots: readonly EvePilot[] }) {
  const t = useT();
  const mine = useEveScanSettings((state) => state.marks);
  // Vazio: as marcas que só a pessoa usa.
  const [communityId, setCommunityId] = useState("");
  const communities = useCommunities().data;
  const guild = useEveGuildMarks().data;
  const changeGuild = useChangeEveGuildMarks();
  const marks: readonly (EveMark & Partial<EveGuildMark>)[] = communityId ? (guild ?? []).filter((mark) => mark.communityId === communityId) : mine;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [level, setLevel] = useState<"high" | "safe">("high");
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const listId = useId();
  const levelId = useId();
  const whoId = useId();
  const hasLogin = useConnectionProviders().data?.some((provider) => provider.provider === "Eve" && provider.available) === true;

  function merge(added: readonly EveMark[]) {
    // Do store: a volta do EVE chega antes de a tela ter o valor novo.
    const current = useEveScanSettings.getState();
    current.change({ marks: mergeMarks(current.marks, added) });
    setMessage({ tone: added.length > 0 ? "info" : "error", text: t(added.length > 0 ? "eve.marksImported" : "eve.marksNone", { count: added.length }) });
  }

  /** Na lista que está na tela. */
  function save(added: readonly EveMark[], imported: boolean) {
    setMessage(null);
    if (communityId && added.length > 0) {
      changeGuild.mutate(
        { communityId, marks: added },
        {
          onSuccess: () => imported && setMessage({ tone: "info", text: t("eve.marksImported", { count: added.length }) }),
          onError: (error) => setMessage({ tone: "error", text: error instanceof ApiError ? error.message : t("eve.marksFailed") }),
        },
      );
    } else if (imported) merge(added);
    else useEveScanSettings.getState().change({ marks: mergeMarks(mine, added) });
  }

  function remove(mark: (typeof marks)[number]) {
    if (mark.id) changeGuild.mutate({ remove: mark.id }, { onError: (error) => setMessage({ tone: "error", text: error instanceof ApiError ? error.message : t("eve.marksFailed") }) });
    else useEveScanSettings.getState().change({ marks: mine.filter((other) => other !== mark) });
  }

  /** Depois da autorização, os standings esperam no servidor por alguns minutos. Sem resultado, a pessoa desistiu. */
  function finishStandings(status: string | null) {
    const failed = () => setMessage({ tone: "error", text: t("eve.standingsFailed") });
    if (status === "ok") readEveStandings().then((standings) => merge(marksFromStandings(standings)), failed);
    else if (status) failed();
  }

  // A volta na página inteira.
  useEffect(() => {
    const url = new URL(window.location.href);
    const status = url.searchParams.get("standings");
    if (!status) return;
    url.searchParams.delete("standings");
    window.history.replaceState(null, "", url.pathname + url.search);
    finishStandings(status);
    // Só na volta: é uma página nova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    save([{ name: name.trim(), level, note: note.trim() }], false);
    setName("");
    setNote("");
  }

  async function standings() {
    setMessage(null);
    try {
      const back = await connectInWindow(startEveStandings);
      if (back) {
        finishStandings(back.get("standings"));
      } else if (useVoiceConnectionStore.getState().target) {
        setMessage({ tone: "error", text: t("eve.leavesVoice") });
      } else {
        // Janela bloqueada (ou app anterior a ela): a página inteira vai ao EVE.
        window.location.href = (await startEveStandings()).authorizationUrl;
      }
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof ApiError ? error.message : t("eve.standingsFailed") });
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.marksTitle")}</h2>
      <p className="text-sm text-ink-500">{t("eve.marksLead")}</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={whoId} className="text-xs font-bold text-ink-300">
          {t("eve.marksWho")}
        </label>
        <select id={whoId} value={communityId} onChange={(event) => setCommunityId(event.target.value)} className={`${FIELD} h-11 max-w-sm`}>
          <option value="">{t("eve.marksMine")}</option>
          {communities?.map((community) => (
            <option key={community.id} value={community.id}>
              {community.name}
            </option>
          ))}
        </select>
      </div>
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
        <Button type="submit" variant="secondary" loading={changeGuild.isPending}>
          {t("eve.marksAdd")}
        </Button>
      </form>

      {marks.length > 0 ? (
        <ul className="flex max-h-64 flex-col divide-y divide-line overflow-y-auto rounded-[14px] border border-line-strong bg-base-850 text-sm">
          {marks.map((mark) => (
            <li key={mark.id ?? mark.name} className="flex min-h-11 items-center gap-3 py-1 pr-1 pl-4">
              <span className={`font-medium ${THREAT_COLOR[mark.level]}`}>{mark.name}</span>
              <span className="min-w-0 flex-1 truncate text-ink-400">{[mark.note, mark.author].filter(Boolean).join(" · ")}</span>
              <span className="text-xs text-ink-500">{t(mark.level === "high" ? "eve.threatHigh" : "eve.threatSafe")}</span>
              {mark.canDelete === false ? null : (
                <Button size="icon" variant="ghost" aria-label={t("eve.marksRemove", { name: mark.name })} onClick={() => remove(mark)}>
                  <CloseIcon size={14} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {/* No app antigo o login do EVE sai para o navegador, e a lista ficaria lá. */}
        {hasLogin && !communityId && !(typeof window !== "undefined" && insideDesktopApp(window) && connectsOnlyInBrowser("eve")) ? (
          <Button size="sm" variant="secondary" onClick={() => void standings()}>
            {t("eve.standingsImport")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          disabled={marks.length === 0}
          onClick={() =>
            copyText(marksToText(marks)).then(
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
            save(marksFromText(pasted), true);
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
