import { useEffect, useMemo, useRef } from "react";
import { INTEL_MESSAGE, INTEL_OPEN, type IntelLive, OPEN_SHORTCUT } from "./intel-live";
import { ApiError } from "@shared/host/api";
import { desktopAddonShortcut, desktopEveAlert, desktopEveLogs } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { desktopPermission, playNotificationSound } from "@shared/host/notify";
import { type EveAlertEvent, realtime, RealtimeEvent } from "@shared/host/realtime";
import { useT } from "@shared/i18n";
import { alertAround, type EveIntelReport, type EveNearbySystem, inAlertRange, readIntel, routeAhead, useEveIntel } from "@shared/lib/eve-intel";
import { useWatchedRoute } from "@shared/lib/eve-route";
import { sendTo, usePublish, useShare } from "@shared/lib/page-messages";
import { AROUND_KEY, INTEL_SYSTEMS_KEY } from "@shared/lib/shared-keys";
import { useEveNearby, useEveRoute } from "@shared/lib/queries-eve";
import { FLEET_ALERTS, NoTargetsError, useFleetAlert } from "@shared/components/use-fleet-alert";

const READ_MS = 2_000;
/** Um combate grava várias linhas por segundo. */
const ATTACKED_MS = 60_000;

/** A página de fundo do eve-intel: lê os canais de intel pelo app de Windows e avisa do que está perto (ADR 0080). Não desenha nada. */
export function EveIntelWatch() {
  const t = useT();
  const logs = useMemo(() => desktopEveLogs(), []);
  const system = useEveIntel((state) => state.system ?? (state.manualSystem || null));
  const { data: nearby, error, failureReason } = useEveNearby(system);
  const problem = error ?? failureReason;
  const failed = problem instanceof ApiError ? problem.message : undefined;
  // A rota que o eve-gates vigia, se ele estiver instalado: os sistemas dela contam como perto.
  const route = useWatchedRoute((state) => state.route);
  const hops = useEveRoute(route).data?.hops;
  const latest = useRef<{ nearby: EveNearbySystem[]; ahead: EveNearbySystem[] }>({ nearby: [], ahead: [] });
  useEffect(() => {
    latest.current = { nearby: nearby ?? [], ahead: routeAhead(hops ?? [], system) };
    alertAround.current = latest.current;
  }, [nearby, hops, system]);

  // Os avisos rápidos: pelo servidor, só de quem vigia um canal que a pessoa também vigia; por uma rede de intel, de
  // qualquer membro. Os dois só dentro do alcance escolhido. O da própria pessoa confirma que saiu.
  useEffect(
    () =>
      realtime.on(RealtimeEvent.EveAlert, (payload) => {
        const alert = payload as EveAlertEvent;
        // O relatório do ThreatScan aparece no painel dele (EveLocalWatch).
        if (alert.scan) return;
        const { channels, reports, addReports, alertJumps } = useEveIntel.getState();
        const watched = new Set(channels.map((channel) => channel.toLowerCase()));
        if (!alert.network && !alert.channels.some((channel) => watched.has(channel.toLowerCase()))) return;
        if (reports.some(({ id }) => id === alert.id) || !inAlertRange(alert.system, alertJumps, latest.current)) return;
        const { nearby: near, ahead } = latest.current;
        const jumps = [...near, ...ahead].find((entry) => entry.system === alert.system)?.jumps ?? null;
        const from = alert.network ? `${alert.from} (${alert.network})` : alert.from;
        addReports([{ id: alert.id, system: alert.system, jumps, speaker: alert.from, text: `${from}: ${alert.text}`, at: Date.now() }], Date.now());
        playNotificationSound();
        if (desktopPermission() === "granted") new Notification(`${alert.from}: ${alert.text}`, { body: alert.system, tag: "eve-intel-alert" });
      }),
    [],
  );

  const help = useOverlayShortcuts((state) => state.help);
  const suspect = useOverlayShortcuts((state) => state.suspect);
  const send = useFleetAlert();
  useEffect(
    () =>
      desktopEveAlert()?.listen([toElectron(help), toElectron(suspect)], (index) => {
        const alert = FLEET_ALERTS[index];
        if (!alert) return;
        send(alert).catch((error: unknown) => {
          // Sem isto, quem está no jogo acharia que o pedido saiu.
          const text = error instanceof ApiError || error instanceof NoTargetsError ? error.message : t("eve.reportFailed");
          useEveIntel.getState().addReports([{ id: `failed-${Date.now()}`, system: "!", jumps: null, speaker: "", text, at: Date.now() }], Date.now());
        });
      }),
    [help, suspect, send, t],
  );

  // O atalho que abre os Ajustes no painel. Ouvido aqui, e não no painel: a página de fundo vive enquanto o addon está
  // ligado, e o painel só existe com a sobreposição aberta. Quem sabe se os Ajustes estão abertos é o painel, por isso
  // o aviso só diz "apertou".
  useEffect(() => {
    const accelerator = toElectron(OPEN_SHORTCUT);
    if (!accelerator) return;
    return desktopAddonShortcut("open")?.listen([accelerator], () => sendTo("panels", { type: INTEL_OPEN }));
  }, []);

  useEffect(() => {
    if (!logs) return;
    let running = false;
    let attackedAt = 0;
    const read = async () => {
      if (running) return;
      running = true;
      try {
        const { channels, maxJumps, muted, attacked, depleted, setRead, addReports } = useEveIntel.getState();
        const chat = await logs.read(channels, attacked || depleted);
        if (!chat) return;
        setRead({ found: chat.found, available: chat.channels, system: chat.system });
        const now = Date.now();
        const hit = attacked && chat.game?.includes("attacked") === true;
        // Conta do último tiro: um combate longo avisa uma vez.
        const ship: EveIntelReport[] = [...(hit && now - attackedAt > ATTACKED_MS ? (["attacked"] as const) : []), ...(depleted && chat.game?.includes("depleted") ? (["depleted"] as const) : [])].map((kind) => ({
          id: `${kind}-${now}`,
          system: chat.system ?? "EVE",
          jumps: null,
          speaker: "EVE",
          text: t(kind === "attacked" ? "eve.shipAttacked" : "eve.shipDepleted"),
          at: now,
        }));
        if (hit) attackedAt = now;
        if (ship.length > 0) {
          addReports(ship, now);
          playNotificationSound();
          if (desktopPermission() === "granted") new Notification(ship[0]!.text, { body: ship[0]!.system, tag: "eve-intel-ship" });
        }
        const reports = readIntel(chat.lines, latest.current.nearby, maxJumps, now, latest.current.ahead);
        addReports(reports, now);
        // "Limpo" não é ameaça: sem som e sem notificação.
        const threats = reports.filter((report) => !report.clear);
        if (threats.length === 0) return;
        const silent = threats.every((report) => muted.some((name) => name.toLowerCase() === report.system.toLowerCase()));
        if (!silent) playNotificationSound();
        if (desktopPermission() === "granted") {
          const closest = threats.reduce((best, report) => ((report.jumps ?? 0) < (best.jumps ?? 0) ? report : best));
          new Notification(t("eve.intelAlert", { system: closest.system, jumps: closest.jumps ?? 0 }), { body: closest.text, tag: "eve-intel", silent });
        }
      } catch {
        // Leitura ou aviso que falhou: a próxima volta tenta de novo.
      } finally {
        running = false;
      }
    };
    void read();
    const timer = window.setInterval(() => void read(), READ_MS);
    return () => window.clearInterval(timer);
  }, [logs, t]);

  // O que a interface e o painel mostram: o que foi lido agora e os avisos recentes.
  const found = useEveIntel((state) => state.found);
  const available = useEveIntel((state) => state.available);
  const current = useEveIntel((state) => state.system);
  const reports = useEveIntel((state) => state.reports);
  const live = useMemo((): IntelLive => ({ found, available, system: current, reports, failed }), [found, available, current, reports, failed]);
  usePublish(INTEL_MESSAGE, live, ["panels", "interface"]);

  // Para os outros addons do EVE, pelo host: os sistemas que o intel citou (a rota do eve-gates marca) e onde a pessoa
  // está (o ThreatScan usa no alcance dos avisos). Os avisos da própria nave ("EVE") não são intel.
  const intelSystems = useMemo(() => [...new Set(reports.filter((report) => report.speaker !== "EVE" && !report.clear).map((report) => report.system))], [reports]);
  useShare(INTEL_SYSTEMS_KEY, intelSystems);
  const around = useMemo(() => ({ nearby: nearby ?? [], ahead: routeAhead(hops ?? [], system) }), [nearby, hops, system]);
  useShare(AROUND_KEY, around);

  return null;
}
