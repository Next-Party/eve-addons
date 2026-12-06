import { useCallback } from "react";
import { api } from "../host/api";
import { useT } from "../i18n";
import { useEveIntel } from "../lib/eve-intel";

/** Os avisos à frota, na ordem dos atalhos. */
export const FLEET_ALERTS = ["help", "suspect"] as const;
export type FleetAlert = (typeof FLEET_ALERTS)[number];

/** Nenhum destino marcado em Meu EVE: o aviso não sai. A mensagem diz onde marcar. */
export class NoTargetsError extends Error {}

/** Os destinos marcados em Meu EVE, como o servidor recebe; nulo sem nenhum. */
export function alertTargets(): { networks: string[]; guild: boolean; channels: string[] } | null {
  const { sendNetworks, sendGuild, channels } = useEveIntel.getState();
  return sendNetworks.length > 0 || sendGuild ? { networks: sendNetworks, guild: sendGuild, channels } : null;
}

/** Manda o aviso às redes de intel e aos servidores marcados; nada é escrito no jogo. */
export function useFleetAlert(): (alert: FleetAlert) => Promise<void> {
  const t = useT();
  return useCallback(
    (alert) => {
      const { system, manualSystem, helpText, suspectText } = useEveIntel.getState();
      const targets = alertTargets();
      if (!targets) return Promise.reject(new NoTargetsError(t("eve.sendNone")));
      const text = alert === "help" ? helpText || t("eve.helpText") : suspectText || t("eve.suspectText");
      return api.post<void>("/api/v1/me/eve/alert", { ...targets, system: system ?? manualSystem, text });
    },
    [t],
  );
}
