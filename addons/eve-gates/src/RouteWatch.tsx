import { ApiError } from "@shared/host/api";
import { desktopAddonShortcut } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { desktopPermission, playNotificationSound } from "@shared/host/notify";
import { useT } from "@shared/i18n";
import { useWatchedRoute } from "@shared/lib/eve-route";
import { newIncidents, routeIncidents } from "@shared/lib/eve-watch";
import { sendTo, usePublish, useShared } from "@shared/lib/page-messages";
import { INTEL_SYSTEMS_KEY } from "@shared/lib/shared-keys";
import { type EveRouteInput, useEveRoute } from "@shared/lib/queries-eve";
import { useEffect, useMemo, useRef } from "react";
import { routeState } from "./route-state";

/** A mensagem com a rota pronta para o painel. */
export const ROUTE_MESSAGE = "route";
/** O atalho da rota foi apertado: o painel abre a edição, ou fecha se já estava aberta. */
export const ROUTE_EDIT = "route.edit";

/**
 * A página de fundo do eve-gates: vigia a rota escolhida na interface, avisa do incidente novo e manda ao painel a rota
 * pronta. Também ouve o atalho da rota. Não desenha nada.
 */
export function RouteWatch() {
  const t = useT();

  // O atalho é ouvido aqui, e não no painel: a página de fundo vive enquanto o addon está ligado, e o painel só existe
  // com a sobreposição aberta. Quem sabe se a edição está aberta é o painel, por isso o aviso só diz "apertou".
  const key = useOverlayShortcuts((state) => state.route);
  useEffect(() => {
    const accelerator = toElectron(key);
    if (!accelerator) return;
    return desktopAddonShortcut("route")?.listen([accelerator], () => sendTo("panels", { type: ROUTE_EDIT }));
  }, [key]);
  const watched = useWatchedRoute((state) => state.route);
  const { data, error, isError } = useEveRoute(watched);
  // Os sistemas que o addon de intel ouviu citar, se ele estiver instalado: marcam a rota.
  const cited = useShared<string[]>(INTEL_SYSTEMS_KEY, []);

  const known = useRef<{ route: EveRouteInput; incidents: Set<string> } | null>(null);
  useEffect(() => {
    if (!watched || !data) return;
    const incidents = routeIncidents(data.hops, data.avoided);
    const fresh = newIncidents(known.current?.route === watched ? known.current.incidents : null, incidents);
    known.current = { route: watched, incidents: new Set(incidents) };
    if (fresh.length === 0) return;
    playNotificationSound();
    if (desktopPermission() === "granted") {
      try {
        const dodged = fresh.filter((system) => data.avoided?.some((gate) => gate.system === system));
        const onRoute = fresh.filter((system) => !dodged.includes(system));
        const body = [onRoute.join(", "), dodged.length > 0 ? t("eve.routeAvoided", { systems: dodged.join(", ") }) : ""].filter(Boolean).join("\n");
        new Notification(t("eve.alertTitle"), { body, tag: "eve-gates" });
      } catch {
        // Bloqueado pelo sistema: o som e o painel continuam.
      }
    }
  }, [watched, data, t]);

  const failed = isError ? (error instanceof ApiError ? error.message : t("eve.routeFailed")) : null;
  const panel = useMemo(() => routeState(watched, data, cited, failed), [watched, data, cited, failed]);
  usePublish(ROUTE_MESSAGE, panel, ["panels"]);

  return null;
}
