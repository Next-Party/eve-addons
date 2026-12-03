"use client";

import { useEffect, useMemo, useRef } from "react";
import { playNotificationSound } from "@/components/shell/NotificationSoundWatcher";
import { userIdFromIdentity } from "@/components/voice/identity";
import { desktopPermission } from "@/lib/desktop-notifications";
import { useEveIntel } from "@/lib/eve-intel";
import { newIncidents, routeIncidents, useEveWatch } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";
import { type EveRouteInput, useEveRoute } from "@/lib/queries-eve";
import { useVoiceConnectionStore } from "@/lib/voice-connection-store";

/** Vigia a rota em qualquer tela: avisa do incidente novo e prepara o que o painel mostra sobre o jogo. Não desenha nada. */
export function EveRouteWatch() {
  const t = useT();
  const watched = useEveWatch((state) => state.route);
  const overlay = useEveWatch((state) => state.overlay);
  const { data } = useEveRoute(watched);
  const room = useVoiceConnectionStore((state) => state.session?.room ?? null);

  const known = useRef<{ route: EveRouteInput; incidents: Set<string> } | null>(null);
  useEffect(() => {
    if (!watched || !data) return;
    const incidents = routeIncidents(data.hops);
    const fresh = newIncidents(known.current?.route === watched ? known.current.incidents : null, incidents);
    known.current = { route: watched, incidents: new Set(incidents) };
    if (fresh.length === 0) return;
    playNotificationSound();
    if (desktopPermission() === "granted") {
      try {
        new Notification(t("eve.alertTitle"), { body: fresh.join(", "), tag: "nextparty-eve-gates" });
      } catch {
        // Bloqueado pelo sistema: o som e a tela continuam.
      }
    }
  }, [watched, data, t]);

  const speakers = JSON.stringify(
    (room?.participants ?? []).filter((person) => room?.speakingUserIds.has(userIdFromIdentity(person.identity).toLowerCase())).map((person) => person.name || person.identity),
  );
  const reports = useEveIntel((state) => state.reports);
  const local = useEveWatch((state) => state.local);
  const market = useEveWatch((state) => state.market);
  const panel = useMemo(() => {
    const hops = data?.hops;
    if (!overlay) return { route: null, intel: [], speakers: [], local, market };
    return {
      local,
      market,
      route: watched && hops ? { stops: watched.stops, jumps: hops.length - 1, live: data.live, gates: hops.flatMap((hop) => hop.gates) } : null,
      intel: reports.slice(0, 3).map(({ id, system, jumps, text }) => ({ id, system, jumps, text })),
      speakers: JSON.parse(speakers) as string[],
    };
  }, [overlay, local, market, watched, data, reports, speakers]);
  const setPanel = useEveWatch((state) => state.setPanel);
  useEffect(() => {
    if (overlay || local || market) setPanel(panel);
  }, [overlay, local, market, panel, setPanel]);

  return null;
}
