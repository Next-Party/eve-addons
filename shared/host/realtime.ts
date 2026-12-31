import { eveHost, type EveRealtimeEventName } from "./index";
import { onServiceEvent } from "./service";

/** Os eventos do tempo real que o addon ouve. */
export const RealtimeEvent = {
  EveMarksUpdated: "eve.marks.updated",
  EveAlert: "eve.alert",
  EveNetworksUpdated: "eve.networks.updated",
  AddonMessage: "addon.message",
} as const satisfies Record<string, EveRealtimeEventName>;

/** O aviso de alguém da frota do EVE a quem vigia um dos mesmos canais de intel (ADR 0080). */
export interface EveAlertEvent {
  id: string;
  from: string;
  channels: string[];
  system: string;
  text: string;
  /** A rede de intel pela qual chegou; nulo: pelo servidor. */
  network?: string | null;
  /** Um relatório do ThreatScan (`encodeScanAlert`), no lugar do texto. */
  scan?: string | null;
}

/** `addon.message`: `userId` é carimbado pelo servidor; `payload` é o `data` do addon, em JSON. */
export interface AddonMessageEvent {
  channelId: string;
  applicationId: string;
  userId: string;
  payload: string;
}

/** Um aviso à frota chega uma vez, mesmo a quem está em dois lugares que o receberam. */
function once(handler: (payload: unknown) => void): (payload: unknown) => void {
  const seen: string[] = [];
  return (payload) => {
    const id = (payload as Partial<EveAlertEvent> | null)?.id;
    if (id) {
      if (seen.includes(id)) return;
      seen.push(id);
      if (seen.length > 50) seen.shift();
    }
    handler(payload);
  };
}

/** De quem hospeda e do serviço dos addons: só um dos dois manda, conforme quem guarda os dados. O recado da sala, só do primeiro. */
function on(event: EveRealtimeEventName, handler: (payload: unknown) => void): () => void {
  if (event === RealtimeEvent.AddonMessage) return eveHost().realtime.on(event, handler);
  const hear = event === RealtimeEvent.EveAlert ? once(handler) : handler;
  const stops = [eveHost().realtime.on(event, hear), onServiceEvent(event, hear)];
  return () => stops.forEach((stop) => stop());
}

export const realtime = {
  on,
  addonSend: (channelId: string, applicationId: string, payload: string) => eveHost().realtime.addonSend(channelId, applicationId, payload),
};
