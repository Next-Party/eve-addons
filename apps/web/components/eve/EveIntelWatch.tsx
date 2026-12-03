"use client";

import { useEffect, useMemo, useRef } from "react";
import { playNotificationSound } from "@/components/shell/NotificationSoundWatcher";
import { desktopEveLogs } from "@/lib/desktop-bridge";
import { desktopPermission } from "@/lib/desktop-notifications";
import { type EveNearbySystem, readIntel, useEveIntel } from "@/lib/eve-intel";
import { useT } from "@/lib/i18n";
import { useEveNearby } from "@/lib/queries-eve";

const READ_MS = 2_000;

/** Lê os canais de intel pelo app de Windows e avisa do que está perto, em qualquer tela (ADR 0080). Não desenha nada. */
export function EveIntelWatch() {
  const t = useT();
  const logs = useMemo(() => desktopEveLogs(), []);
  const system = useEveIntel((state) => state.system ?? (state.manualSystem || null));
  const nearby = useEveNearby(system).data;
  const latest = useRef<EveNearbySystem[]>([]);
  useEffect(() => {
    latest.current = nearby ?? [];
  }, [nearby]);

  useEffect(() => {
    if (!logs) return;
    let running = false;
    const read = async () => {
      if (running) return;
      running = true;
      try {
        const { channels, maxJumps, setRead, addReports } = useEveIntel.getState();
        const chat = await logs.read(channels);
        if (!chat) return;
        setRead({ found: chat.found, available: chat.channels, system: chat.system });
        const reports = readIntel(chat.lines, latest.current, maxJumps, Date.now());
        addReports(reports, Date.now());
        if (reports.length === 0) return;
        playNotificationSound();
        if (desktopPermission() === "granted") {
          const closest = reports.reduce((best, report) => (report.jumps < best.jumps ? report : best));
          new Notification(t("eve.intelAlert", { system: closest.system, jumps: closest.jumps }), { body: closest.text, tag: "nextparty-eve-intel" });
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

  return null;
}
