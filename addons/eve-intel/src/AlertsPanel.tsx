import { EveIntelChannels, EveIntelMuted, EveIntelShipAlerts, EveIntelWhere } from "@shared/components/EveIntelFields";
import { PanelBody } from "@shared/components/PanelBody";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { hasFleetAlerts } from "@shared/lib/app-features";
import { intelAge, shownIntelReports } from "@shared/lib/eve-intel";
import type { EveIntelPanelReport } from "@shared/lib/eve-watch";
import { useMessages } from "@shared/lib/page-messages";
import { isPreview, usePanelList, usePanelOption, usePanelState, useShowRows } from "@shared/lib/panel";
import { useNow } from "@shared/lib/use-now";
import clsx from "clsx";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { INTEL_MESSAGE, INTEL_OPEN, type IntelLive } from "./intel-live";

/**
 * O painel dos alertas de intel sobre o jogo: os avisos perto, os novos primeiro, com a idade de cada um, e embaixo os
 * Ajustes recolhidos (canais, onde a pessoa está, alcance, silêncio e avisos da nave), para não precisar trocar de
 * janela. As redes de intel e o que é grande ficam na interface.
 */
/** O máximo de "Alertas visíveis" no manifesto: lá ele é "Todos". */
const ALERTS_ALL = 10;
/** O que vai em cada alerta, como no manifesto (`detalhes`). */
const DEFAULT_DETAILS = ["distancia", "idade"] as const;

export function AlertsPanel() {
  const t = useT();
  const live = usePanelState<IntelLive>(INTEL_MESSAGE, (sample) => ({ found: true, available: [], system: null, reports: sample.intel.map((report) => ({ ...report, speaker: "" })) }));
  const preview = useMemo(isPreview, []);
  // Opções do painel no cartão do overlay.
  // "Alertas visíveis": quantos aparecem de uma vez, os novos em cima; o resto rola. No máximo ("Todos"), não limita.
  const count = usePanelOption("count", 3);
  const showClear = usePanelOption("clear", true);
  const details = usePanelList("detalhes", DEFAULT_DETAILS);
  const showDistance = details.includes("distancia");
  const showAge = details.includes("idade");
  const list = useRef<HTMLDivElement>(null);
  const showSettings = usePanelOption("settings", true);
  const settingsOpenByDefault = usePanelOption("settings-open", false);

  // Abertos ou fechados pela pessoa; até ela mexer, vale a opção. `grab`: abertos pelo atalho, com a pessoa ainda no
  // jogo, então o painel pede o teclado (pelo clique, o kit pede ao entrar num campo).
  const [openState, setOpenState] = useState<boolean | null>(null);
  const [grab, setGrab] = useState(false);
  // A prévia do cartão de opções não muda dados: sem Ajustes.
  const open = !preview && (openState ?? settingsOpenByDefault);
  function setOpen(next: boolean, byShortcut = false) {
    setOpenState(next);
    setGrab(next && byShortcut);
  }
  // O atalho (a página de fundo ouve e avisa): abre os Ajustes com o teclado ou, se já estavam abertos, fecha.
  useMessages((message) => {
    if (message.type === INTEL_OPEN && !preview) setOpen(!open, true);
  });

  const shown: EveIntelPanelReport[] = shownIntelReports(live?.reports ?? [], showClear, Number.POSITIVE_INFINITY);
  const now = useNow(30_000, shown.length > 0);
  useShowRows(list, count >= ALERTS_ALL ? 0 : count, [shown, showDistance, showAge], "p");
  // Sem alerta, o card some; com os Ajustes abertos, fica, senão não haveria onde mexer. Sem os vizinhos também fica: sumir
  // diria que não há ninguém perto.
  const failed = live?.failed;
  if (shown.length === 0 && !open && !failed) return null;
  return (
    <PanelBody label={t("eve.hudIntel")}>
      {failed ? <p className="text-danger-400">{failed}</p> : null}
      {shown.length === 0 && !failed ? <p className="text-ink-400">{t("eve.hudIntelEmpty")}</p> : null}
      <div ref={list}>
        {shown.map((report) => {
          // A cor segue a idade mesmo com ela escondida: o alerta novo continua em vermelho.
          const age = intelAge(report.at, now);
          return (
            <p key={report.id} className={clsx("truncate font-bold", report.clear ? "text-ink-400" : age === null ? "text-danger-400" : "text-warning-400")}>
              {report.jumps === null || !showDistance ? report.system : t("eve.intelReport", { system: report.system, jumps: report.jumps })}{" "}
              <span className="font-normal">{report.clear ? t("eve.intelClear") : report.text}</span>
              {age === null || !showAge ? null : <span className="font-normal text-ink-400"> · {t("eve.intelAge", { minutes: age })}</span>}
            </p>
          );
        })}
      </div>
      {!preview && (showSettings || open) ? (
        <IntelSettings open={open} grab={grab} available={live?.available ?? []} system={live?.system ?? null} onToggle={() => setOpen(!open)} onClose={() => setOpen(false)} />
      ) : null}
    </PanelBody>
  );
}

/**
 * Os Ajustes recolhidos num título embaixo dos alertas: aberto, cresce para baixo, sem tirar os alertas da vista.
 * Aberto pelo atalho (`grab`), pede o teclado, põe o foco no primeiro campo e devolve ao fechar; voltar ao jogo (a
 * janela perde o foco) fecha, como a rota.
 */
function IntelSettings({
  open,
  grab,
  available,
  system,
  onToggle,
  onClose,
}: {
  open: boolean;
  grab: boolean;
  available: readonly string[];
  system: string | null;
  onToggle: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const bodyId = useId();
  const body = useRef<HTMLDivElement>(null);

  // Sair do campo devolve ao jogo o teclado que o kit pediu; o que o painel pediu (`grab`) volta no efeito abaixo.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = () => {
      (document.activeElement as HTMLElement | null)?.blur();
      onClose();
    };
  });

  useEffect(() => {
    if (!grab) return;
    desktopOverlayInteract(true);
    const first = body.current?.querySelector("input");
    first?.focus();
    first?.select();
    const leave = () => close.current();
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("blur", leave);
      desktopOverlayInteract(false);
    };
  }, [grab]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.defaultPrevented) close.current();
  }

  return (
    <div className="mt-1 border-t border-line pt-1">
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle} className="flex w-full items-center gap-1.5 text-left font-semibold text-ink-300 hover:text-ink-100">
        <span aria-hidden="true" className={clsx("inline-block transition-transform", open && "rotate-90")}>
          ▸
        </span>
        <span className="min-w-0 flex-1 truncate">{t("eve.intelSettings")}</span>
      </button>
      {open ? (
        <div ref={body} id={bodyId} onKeyDown={onKeyDown} className="mt-1 flex flex-col gap-2 select-text">
          <EveIntelWhere compact system={system} />
          <EveIntelChannels compact available={available} />
          <EveIntelMuted compact />
          {hasFleetAlerts() ? <EveIntelShipAlerts compact /> : null}
          <button type="button" onClick={() => close.current()} className="self-end rounded px-2 py-1 text-xs text-ink-400 hover:text-ink-100">
            {t("eve.intelSettingsClose")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
