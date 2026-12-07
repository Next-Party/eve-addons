import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@shared/host/api";
import { desktopEveScan } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { playNotificationSound } from "@shared/host/notify";
import { type AddonMessageEvent, type EveAlertEvent, realtime, RealtimeEvent } from "@shared/host/realtime";
import { userIdFromIdentity, useVoiceConnectionStore } from "@shared/host/voice";
import { countShips, parseDscan } from "@shared/lib/eve-dscan";
import { alertAround, type EveAround, inAlertRange, useEveIntel } from "@shared/lib/eve-intel";
import { encodeScanAlert, readScanAlert, SCAN_ALERT_ID } from "./eve-scan-alert";
import { useRecordScan } from "./eve-scan-history";
import { copiedPilots, rankPilots, scanSummary, useEveLocalNames, useEveScanSettings } from "@shared/lib/eve-threat";
import type { EveLocalResult } from "@shared/lib/eve-watch";
import { useMessages, usePublish, useShared } from "@shared/lib/page-messages";
import { AROUND_KEY } from "@shared/lib/shared-keys";
import { useEveLocal, useEveMarks } from "@shared/lib/queries-eve";
import { useEveShips } from "@shared/lib/queries-eve-tools";
import { alertTargets } from "@shared/components/use-fleet-alert";
import { LOCAL_CLOSE, LOCAL_MESSAGE, LOCAL_PIN, SCAN_MESSAGE } from "./local-messages";

const CLEAR_SECONDS = 5;
const EMPTY_AROUND: EveAround = { nearby: [], ahead: [] };
/** Com o painel ligado até a próxima análise, o aviso de outra pessoa ainda some. */
const ALERT_SECONDS = 20;
/** A transição do HUD (`duration-1000`). */
const FADE_MS = 1000;

/**
 * A página de fundo do ThreatScan: analisa os nomes copiados do Local pelo atalho e manda ao painel, que mostra sobre o
 * jogo por uns segundos (ADR 0080). Não desenha nada.
 */
export function EveLocalWatch() {
  const key = useOverlayShortcuts((state) => state.scan);
  const reportKey = useOverlayShortcuts((state) => state.report);
  const { detailed, seconds } = useEveScanSettings();
  const marks = useEveMarks();
  const [local, setLocal] = useState<EveLocalResult | null>(null);
  // Travado pelo painel: o resultado fica na tela até a pessoa fechar (com muita gente, 10 s não dá para ler).
  const [pinned, setPinned] = useState(false);
  const { names, dscan: rows, setNames, setDscan } = useEveLocalNames();
  const { data: classes, isError: noClasses } = useEveShips(rows !== null);
  const dscan = useMemo(() => (rows && classes ? countShips(rows, classes) : undefined), [rows, classes]);
  const { pilots, stats, status } = useEveLocal(names);
  const ranked = useMemo(() => rankPilots(pilots, stats, marks), [pilots, stats, marks]);
  useRecordScan(names, ranked);
  // Cada aperto conta, mesmo com os mesmos nomes: o painel volta a aparecer.
  const [press, setPress] = useState<{ copied: boolean } | null>(null);

  const [notice, setNotice] = useState<EveLocalResult["notice"]>(null);

  // Onde a pessoa está, do addon de intel pelo host: sem ele instalado, o alcance não filtra (inAlertRange).
  const around = useShared<EveAround>(AROUND_KEY, EMPTY_AROUND);
  useEffect(() => {
    alertAround.current = around;
  }, [around]);

  /** O aviso de outra pessoa da sala: fica na frente da análise daqui até sumir ou a pessoa usar um atalho. */
  const [alert, setAlert] = useState<EveLocalResult | null>(null);
  useEffect(
    () =>
      realtime.on(RealtimeEvent.AddonMessage, (payload) => {
        const event = payload as AddonMessageEvent | null;
        const { target, session } = useVoiceConnectionStore.getState();
        if (event?.applicationId?.toLowerCase() !== SCAN_ALERT_ID || event.channelId?.toLowerCase() !== target?.channelId.toLowerCase()) return;
        const found = readScanAlert(event.payload);
        if (!found) return;
        const { pilots, ...rest } = found;
        const sender = session?.room.participants.find((person) => userIdFromIdentity(person.identity).toLowerCase() === event.userId.toLowerCase());
        setAlert({ status: "success", detailed: false, pilots, leaving: false, alert: { from: sender?.name || "?", ...rest } });
        playNotificationSound();
      }),
    [],
  );
  // O mesmo relatório por uma rede de intel ou pelo servidor. Quem está na sala e na rede recebe duas vezes: o segundo
  // só repete o painel.
  useEffect(
    () =>
      realtime.on(RealtimeEvent.EveAlert, (payload) => {
        const event = payload as EveAlertEvent | null;
        const found = event?.scan ? readScanAlert(event.scan) : null;
        if (!event || !found || !inAlertRange(found.system ?? "", useEveIntel.getState().alertJumps, alertAround.current)) return;
        const { pilots, ...rest } = found;
        setAlert({ status: "success", detailed: false, pilots, leaving: false, alert: { from: event.network ? `${event.from} (${event.network})` : event.from, ...rest } });
        playNotificationSound();
      }),
    [],
  );

  /** Manda as ameaças da última análise ao ThreatScan de quem está na sala de voz. Cada análise vai uma vez só. */
  const reported = useRef<readonly string[] | null>(null);
  const report = useRef(() => {});
  useEffect(() => {
    report.current = () => {
      setPress({ copied: false });
      setAlert(null);
      // O painel já diz que ainda está analisando.
      if (status === "pending" || reported.current === names) return;
      const { threats } = scanSummary(ranked);
      if (threats.length === 0) {
        setNotice("reportEmpty");
        return;
      }
      // À sala de voz em que a pessoa está e às redes de intel e servidores marcados em Meu EVE.
      const channelId = useVoiceConnectionStore.getState().target?.channelId;
      const targets = alertTargets();
      if (!channelId && !targets) {
        setNotice("reportNoRoom");
        return;
      }
      const { system, manualSystem } = useEveIntel.getState();
      const payload = encodeScanAlert(system, threats, ranked.length);
      if (payload === null) {
        setNotice("reportFailed");
        return;
      }
      const inRoom = channelId ? realtime.addonSend(channelId, SCAN_ALERT_ID, payload) : false;
      const done = (sent: boolean) => {
        if (sent) reported.current = names;
        setNotice(sent ? "reportSent" : "reportFailed");
      };
      if (!targets) {
        done(inRoom);
        return;
      }
      api.post<void>("/api/v1/me/eve/alert", { ...targets, system: system ?? manualSystem, scan: payload }).then(
        () => done(true),
        () => done(inRoom),
      );
    };
  });

  useEffect(
    () =>
      desktopEveScan()?.listen(
        [toElectron(key), toElectron(reportKey)],
        // Sem análise ao copiar: um Ctrl+C em outra janela do jogo virava varredura. Só o atalho analisa.
        false,
        (text, copied) => {
          const scanned = parseDscan(text);
          const found = scanned ? [] : copiedPilots(text);
          // Ao copiar, um nome só pode ser qualquer coisa do jogo: o Local tem sempre mais gente.
          if (copied && !scanned && found.length < 2) return;
          setPress({ copied });
          setAlert(null);
          setNotice(null);
          if (scanned) setDscan(scanned);
          else setNames(found);
        },
        () => report.current(),
      ),
    [key, reportKey, setNames, setDscan],
  );

  useEffect(() => {
    if (!press && !alert) return;
    // Copiou uma lista que não era de pilotos: não fica nada na tela.
    if (!alert && press?.copied && !rows && ranked.length === 0 && status !== "pending") {
      setLocal(null);
      return;
    }
    const result: EveLocalResult = alert ?? { status: rows && !dscan ? (noClasses ? "error" : "pending") : status, detailed, pilots: ranked, leaving: false, notice, dscan };
    setLocal(result);
    if (result.status === "pending") return;
    const { threats, missing } = scanSummary(result.pilots);
    // Limpo, some logo. Recomeça a cada resposta: o tempo conta da última.
    const hold = result.dscan || result.detailed || threats.length > 0 || missing > 0 ? seconds || (alert ? ALERT_SECONDS : 0) : CLEAR_SECONDS;
    if (hold === 0 || pinned) return;
    const fade = window.setTimeout(() => setLocal({ ...result, leaving: true }), hold * 1000);
    const hide = window.setTimeout(() => {
      // Depois do aviso, volta a análise daqui, se ainda estava na tela.
      if (alert) setAlert(null);
      else setPress(null);
      if (!alert || !press) setLocal(null);
    }, hold * 1000 + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, [press, alert, status, detailed, seconds, ranked, rows, dscan, noClasses, notice, setLocal, pinned]);

  useMessages((message) => {
    if (message.type === LOCAL_PIN) setPinned(message.value === true);
    if (message.type === LOCAL_CLOSE) {
      setPinned(false);
      setAlert(null);
      setPress(null);
      setLocal(null);
    }
  });
  const shown = useMemo(() => (local ? { ...local, leaving: local.leaving && !pinned, pinned } : null), [local, pinned]);
  usePublish(LOCAL_MESSAGE, shown, ["panels"]);
  // Os copiados no jogo aparecem na interface também.
  const scan = useMemo(() => ({ names, dscan: rows }), [names, rows]);
  usePublish(SCAN_MESSAGE, scan, ["interface"]);

  return null;
}
