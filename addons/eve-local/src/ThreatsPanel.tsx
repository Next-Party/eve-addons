import { PanelBody } from "@shared/components/PanelBody";
import { useT } from "@shared/i18n";
import { type EveThreat, scanSummary, THREAT_COLOR, topRoles } from "@shared/lib/eve-threat";
import type { EveLocalResult } from "@shared/lib/eve-watch";
import { isPreview, usePanelOption, usePanelState } from "@shared/lib/panel";
import { sendTo } from "@shared/lib/page-messages";
import { CloseIcon } from "@shared/ui/icons";
import clsx from "clsx";
import { useMemo } from "react";
import { LOCAL_CLOSE, LOCAL_MESSAGE, LOCAL_PIN } from "./local-messages";
import style from "./threats-panel.module.css";

/** Linhas por coluna: cabe numa tela de 1080. */
const LOCAL_ROWS = 45;

const LOCAL_TEXT = { idle: "eve.scanNothing", pending: "eve.scanPending", error: "eve.localFailed", success: "eve.localEmpty" } as const;

/** O ícone de reputação do Local para cada ameaça: péssima, ruim e boa (as marcadas como seguras). */
const STANDING: Partial<Record<EveThreat, "terrible" | "bad" | "good">> = { high: "terrible", medium: "bad", safe: "good" };

/** O painel do ThreatScan sobre o jogo: só as ameaças ou, detalhado, todos com aliança e perigo. Some sozinho. */
export function ThreatsPanel() {
  const t = useT();
  const local = usePanelState<EveLocalResult>(LOCAL_MESSAGE, (sample) => sample.local);
  const preview = useMemo(isPreview, []);
  // Opções do painel no cartão do overlay: quantas ameaças no modo compacto (o resto vira um número) e as naves.
  const limit = usePanelOption("limit", 12);
  const roles = usePanelOption("roles", true);
  if (!local) return null;
  const pilots = local.pilots;
  const { threats, missing } = scanSummary(pilots);
  const detailed = local.detailed;
  const shown = detailed ? pilots : threats.slice(0, limit);
  const alert = local.alert;
  const count = alert?.count ?? threats.length;
  const columns = Math.max(1, Math.ceil(shown.length / LOCAL_ROWS));
  return (
    <PanelBody label={t("eve.hudLocal")} className={clsx("transition-opacity duration-1000 starting:opacity-0", local.leaving && "opacity-0")}>
      {/* Travar mantém o resultado na tela até fechar; o mouse sobre o painel basta, sem abrir o editor. Na prévia, não. */}
      <div className={clsx("flex items-center justify-end gap-1", preview && "hidden")}>
        <button
          type="button"
          aria-pressed={local.pinned === true}
          onClick={() => sendTo("background", { type: LOCAL_PIN, value: local.pinned !== true })}
          className={clsx("rounded px-1.5 text-xs font-semibold", local.pinned ? "bg-brand-500/20 text-brand-300" : "text-ink-400 hover:text-ink-100")}
        >
          {t(local.pinned ? "eve.scanUnpin" : "eve.scanPin")}
        </button>
        <button type="button" aria-label={t("eve.scanClose")} title={t("eve.scanClose")} onClick={() => sendTo("background", { type: LOCAL_CLOSE })} className="rounded p-0.5 text-ink-400 hover:text-ink-100">
          <CloseIcon size={12} />
        </button>
      </div>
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
        <ul
          className={clsx(style.rows, "grid grid-flow-col gap-x-3")}
          style={{ gridTemplateRows: `repeat(${Math.min(shown.length, LOCAL_ROWS)}, auto)`, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {shown.map((pilot) => (
            <li key={pilot.id} className={clsx("flex min-w-0 gap-1.5 px-1 leading-5 font-medium", THREAT_COLOR[pilot.threat])}>
              <span aria-hidden className={clsx(style.standing, STANDING[pilot.threat] && style[STANDING[pilot.threat]!])} />
              <span className="min-w-0 flex-1 truncate">
                {pilot.name} <span className="font-normal text-ink-400">{[...(roles ? topRoles(pilot.stats) : []), pilot.note].filter(Boolean).join(" · ")}</span>
              </span>
              {detailed ? (
                <>
                  <span className="w-28 shrink-0 truncate font-normal text-ink-400">{pilot.alliance ?? pilot.corporation}</span>
                  <span className="w-10 shrink-0 text-right">{pilot.stats ? `${pilot.stats.danger}%` : "—"}</span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {local.notice ? <p className="font-bold text-ink-100">{t(`eve.${local.notice}`)}</p> : null}
      {!detailed && count > shown.length ? <p className="text-ink-300">+{count - shown.length}</p> : null}
      {missing > 0 ? <p className="text-ink-400">{t("eve.scanMissing", { count: missing })}</p> : null}
    </PanelBody>
  );
}
