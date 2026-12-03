"use client";

import { useEffect, useMemo, useRef } from "react";
import { playNotificationSound } from "@/components/shell/NotificationSoundWatcher";
import { userIdFromIdentity } from "@/components/voice/identity";
import { desktopPermission } from "@/lib/desktop-notifications";
import { useEveIntel } from "@/lib/eve-intel";
import { newCamps, useEveWatch } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";
import { type EveRouteInput, useEveRoute } from "@/lib/queries-eve";
import { useVoiceConnectionStore } from "@/lib/voice-connection-store";

/** Vigia a rota em qualquer tela: avisa do camp novo e prepara o que o painel mostra sobre o jogo. Não desenha nada. */
export function EveRouteWatch() {
  const t = useT();
  const watched = useEveWatch((state) => state.route);
  const overlay = useEveWatch((state) => state.overlay);
  const { data } = useEveRoute(watched);
  const room = useVoiceConnectionStore((state) => state.session?.room ?? null);

  const known = useRef<{ route: EveRouteInput; systems: Set<string> } | null>(null);
  useEffect(() => {
    if (!watched || !data) return;
    const systems = data.hops.filter((hop) => hop.gates.some((gate) => gate.camped)).map((hop) => hop.system);
    const fresh = newCamps(known.current?.route === watched ? known.current.systems : null, systems);
    known.current = { route: watched, systems: new Set(systems) };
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
  const panel = useMemo(() => {
    const hops = data?.hops;
    return {
      route: hops ? { from: hops[0]!.system, to: hops.at(-1)!.system, jumps: hops.length - 1, live: data.live, gates: hops.flatMap((hop) => hop.gates) } : null,
      intel: reports.slice(0, 3).map(({ id, system, jumps, text }) => ({ id, system, jumps, text })),
      speakers: JSON.parse(speakers) as string[],
    };
  }, [data, reports, speakers]);
  const setPanel = useEveWatch((state) => state.setPanel);
  useEffect(() => {
    if (overlay) setPanel(panel);
  }, [overlay, panel, setPanel]);

  return null;
}
