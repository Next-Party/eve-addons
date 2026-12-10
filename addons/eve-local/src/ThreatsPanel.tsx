import { PanelBody } from "@shared/components/PanelBody";
import { useT } from "@shared/i18n";
import { type EveMark, type EveThreat, scanSummary, THREAT_COLOR, topRoles, useEveScanSettings } from "@shared/lib/eve-threat";
import type { EveLocalResult } from "@shared/lib/eve-watch";
import { isPreview, usePanelOption, usePanelState } from "@shared/lib/panel";
import { sendTo } from "@shared/lib/page-messages";
import { useWidth } from "@shared/lib/use-width";
import { CloseIcon } from "@shared/ui/icons";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { LOCAL_CLOSE, LOCAL_MESSAGE, LOCAL_PIN } from "./local-messages";
import { nextScanSeconds, ownMarkLevel, toggleMark } from "./panel-marks";
import style from "./threats-panel.module.css";

/** Linhas por coluna: cabe numa tela de 1080. */
const LOCAL_ROWS = 45;
/**
 * A largura mínima de uma coluna. Com o Local cheio, a lista se divide em colunas só se o painel tiver largura para
 * elas; antes, 267 pilotos viravam 6 colunas num painel estreito e os nomes se sobrepunham.
 */
const COLUMN_MIN = { compact: 170, detailed: 300 } as const;

/** Quantas colunas: as que a lista pede (até LOCAL_ROWS por coluna), sem passar das que cabem na largura. */
export function scanColumns(count: number, width: number, detailed: boolean): number {
  const wanted = Math.max(1, Math.ceil(count / LOCAL_ROWS));
  const fit = Math.max(1, Math.floor(width / COLUMN_MIN[detailed ? "detailed" : "compact"]));
  return Math.min(wanted, fit);
}

const LOCAL_TEXT = { idle: "eve.scanNothing", pending: "eve.scanPending", error: "eve.localFailed", success: "eve.localEmpty" } as const;

/** O ícone de reputação do Local para cada ameaça: péssima, ruim e boa (as marcadas como seguras). */
const STANDING: Partial<Record<EveThreat, "terrible" | "bad" | "good">> = { high: "terrible", medium: "bad", safe: "good" };

const HEAD_BUTTON = "rounded px-1.5 text-xs font-semibold";
const HEAD_ON = "bg-brand-500/20 text-brand-300";
const HEAD_OFF = "text-ink-400 hover:text-ink-100";

/**
 * O painel do ThreatScan sobre o jogo: só as ameaças ou, detalhado, todos com aliança e perigo. Some sozinho.
 *
 * O modo detalhado e o tempo na tela ficam no próprio painel, e não nas opções do cartão: são o mesmo valor da
 * interface (o store `useEveScanSettings`, guardado no armazenamento do addon), e quem os usa é a página de fundo, que
 * decide o que mandar e quanto tempo deixar na tela. Uma opção do cartão seria uma cópia guardada pelo motor.
 */
export function ThreatsPanel() {
  const t = useT();
  const local = usePanelState<EveLocalResult>(LOCAL_MESSAGE, (sample) => sample.local);
  const preview = useMemo(isPreview, []);
  // Opções do painel no cartão do overlay: quantas ameaças no modo compacto (o resto vira um número) e as naves.
  const limit = usePanelOption("limit", 12);
  const roles = usePanelOption("roles", true);
  // O mesmo store da interface: mudar aqui grava, e a página de fundo e a interface releem na hora.
  const { marks, seconds, detailed: detailedSetting, change } = useEveScanSettings();
  const [options, setOptions] = useState(false);
  const [marking, setMarking] = useState(false);
  // A largura do painel decide quantas colunas cabem.
  const [measure, width] = useWidth();
  if (!local) return null;
  const pilots = local.pilots;
  const { threats, missing } = scanSummary(pilots);
  const detailed = local.detailed;
  // Marcando, a lista mostra todos: dá para marcar quem ainda não é ameaça.
  const all = detailed || marking;
  const shown = all ? pilots : threats.slice(0, limit);

  function mark(name: string, level: EveMark["level"]) {
    const current = useEveScanSettings.getState();
    current.change({ marks: toggleMark(current.marks, name, level) });
  }

  function startMarking() {
    // Marcando, o resultado não pode sumir no meio: trava na tela (a pessoa destrava no botão ao lado).
    if (!marking && local?.pinned !== true) sendTo("background", { type: LOCAL_PIN, value: true });
    setMarking(!marking);
  }
  const alert = local.alert;
  const count = alert?.count ?? threats.length;
  const columns = scanColumns(shown.length, width, detailed);
  const rows = Math.ceil(shown.length / columns);
  return (
    <PanelBody ref={measure} label={t("eve.hudLocal")} className={clsx("transition-opacity duration-1000 starting:opacity-0", local.leaving && "opacity-0")}>
      {/* Travar mantém o resultado na tela até fechar; o mouse sobre o painel basta, sem abrir o editor. Na prévia, não. */}
      <div className={clsx("flex items-center gap-1", preview && "hidden")}>
        <button type="button" aria-expanded={options} onClick={() => setOptions(!options)} className={clsx(HEAD_BUTTON, options ? HEAD_ON : HEAD_OFF)}>
          {t("eve.scanCardOptions")}
        </button>
        {pilots.length > 0 ? (
          <button type="button" aria-pressed={marking} onClick={startMarking} className={clsx(HEAD_BUTTON, marking ? HEAD_ON : HEAD_OFF)}>
            {t("eve.scanCardMark")}
          </button>
        ) : null}
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={local.pinned === true}
          onClick={() => sendTo("background", { type: LOCAL_PIN, value: local.pinned !== true })}
          className={clsx(HEAD_BUTTON, local.pinned ? HEAD_ON : HEAD_OFF)}
        >
          {t(local.pinned ? "eve.scanUnpin" : "eve.scanPin")}
        </button>
        <button type="button" aria-label={t("eve.scanClose")} title={t("eve.scanClose")} onClick={() => sendTo("background", { type: LOCAL_CLOSE })} className="rounded p-0.5 text-ink-400 hover:text-ink-100">
          <CloseIcon size={12} />
        </button>
      </div>
      {options && !preview ? (
        // Só cliques: o painel não pede o teclado, e a pessoa continua no jogo.
        <div className="flex flex-wrap items-center gap-1 border-b border-line pb-1">
          <button
            type="button"
            aria-pressed={detailedSetting}
            onClick={() => change({ detailed: !detailedSetting })}
            className={clsx(HEAD_BUTTON, detailedSetting ? HEAD_ON : HEAD_OFF)}
          >
            {t("eve.scanDetailed")}
          </button>
          <button
            type="button"
            aria-label={t("eve.scanCardSecondsLabel", { value: seconds === 0 ? t("eve.scanCardForever") : t("eve.scanCardFor", { count: seconds }) })}
            onClick={() => change({ seconds: nextScanSeconds(seconds) })}
            className={clsx(HEAD_BUTTON, HEAD_OFF)}
          >
            {t("eve.scanCardSeconds")}: <span className="text-ink-100">{seconds === 0 ? t("eve.scanCardForever") : t("eve.scanCardFor", { count: seconds })}</span>
          </button>
        </div>
      ) : null}
      {alert ? (
        <p className="font-bold text-ink-100">
          {t("eve.reportFrom", { name: alert.from })}
          {alert.system ? ` · ${alert.system}` : ""}
        </p>
      ) : null}
      {local.dscan ? <p className="font-bold text-ink-100">{t("eve.dscanShips", { count: local.dscan.reduce((sum, { count: ships }) => sum + ships, 0) })}</p> : null}
      {local.dscan?.map((group) => (
        <p key={group.name} className="flex gap-2 leading-5 font-medium">
          <span className="min-w-0 flex-1 truncate">{group.name}</span>
          <span>{group.count}</span>
        </p>
      ))}
      {!local.dscan && pilots.length === 0 ? <p>{t(LOCAL_TEXT[local.status])}</p> : null}
      {pilots.length > 0 ? (
        <p className={clsx("font-bold", threats.length > 0 ? THREAT_COLOR[threats[0]!.threat] : missing > 0 ? "text-ink-100" : "text-success-400")}>
          {threats.length > 0 ? t("eve.scanThreats", { count, total: alert?.total ?? pilots.length }) : missing > 0 ? t("eve.scanPending") : t("eve.scanClear", { total: pilots.length })}
        </p>
      ) : null}
      {shown.length > 0 ? (
        // Mais linhas do que cabem na tela: rola, em vez de espremer colunas.
        <ul
          className={clsx(style.rows, "grid max-h-[80vh] grid-flow-col gap-x-3 overflow-y-auto")}
          style={{ gridTemplateRows: `repeat(${rows}, auto)`, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {shown.map((pilot) => (
            // Sem reticências: o que não cabe na linha (naves, nota, aliança) desce para a de baixo.
            <li key={pilot.id} className={clsx("flex min-w-0 flex-wrap items-start gap-x-1.5 px-1 leading-5 font-medium", THREAT_COLOR[pilot.threat])}>
              <span aria-hidden className={clsx(style.standing, STANDING[pilot.threat] && style[STANDING[pilot.threat]!])} />
              <span className="min-w-24 flex-1 break-words">
                {pilot.name} <span className="font-normal text-ink-400">{[...(roles ? topRoles(pilot.stats) : []), pilot.note].filter(Boolean).join(" · ")}</span>
              </span>
              {detailed ? (
                <span className="ml-auto flex min-w-0 gap-1.5">
                  <span className="min-w-0 break-words font-normal text-ink-400">{pilot.alliance ?? pilot.corporation}</span>
                  <span className="w-10 shrink-0 text-right">{pilot.stats ? `${pilot.stats.danger}%` : "—"}</span>
                </span>
              ) : null}
              {marking && !preview ? <MarkButtons name={pilot.name} level={ownMarkLevel(marks, pilot.name)} onMark={mark} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {local.notice ? <p className="font-bold text-ink-100">{t(`eve.${local.notice}`)}</p> : null}
      {!all && count > shown.length ? <p className="text-ink-300">+{count - shown.length}</p> : null}
      {missing > 0 ? <p className="text-ink-400">{t("eve.scanMissing", { count: missing })}</p> : null}
    </PanelBody>
  );
}

/** Os dois botões de marca de um piloto, como os ícones de reputação do Local: − é ameaça, + é amigo. */
function MarkButtons({ name, level, onMark }: { name: string; level: EveMark["level"] | null; onMark: (name: string, level: EveMark["level"]) => void }) {
  const t = useT();
  return (
    <span className="flex shrink-0 gap-0.5">
      <button
        type="button"
        aria-pressed={level === "high"}
        aria-label={t("eve.scanCardMarkThreat", { name })}
        title={t("eve.scanCardMarkThreat", { name })}
        onClick={() => onMark(name, "high")}
        className={clsx("w-4 rounded font-bold", level === "high" ? "bg-danger-500/30 text-danger-400" : "text-ink-400 hover:text-danger-400")}
      >
        −
      </button>
      <button
        type="button"
        aria-pressed={level === "safe"}
        aria-label={t("eve.scanCardMarkFriend", { name })}
        title={t("eve.scanCardMarkFriend", { name })}
        onClick={() => onMark(name, "safe")}
        className={clsx("w-4 rounded font-bold", level === "safe" ? "bg-brand-500/30 text-brand-300" : "text-ink-400 hover:text-brand-300")}
      >
        +
      </button>
    </span>
  );
}
