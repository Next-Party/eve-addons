import { eveHost, type EveRealtimeEventName } from "./index";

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

export const realtime = {
  on: (event: EveRealtimeEventName, handler: (payload: unknown) => void) => eveHost().realtime.on(event, handler),
  addonSend: (channelId: string, applicationId: string, payload: string) => eveHost().realtime.addonSend(channelId, applicationId, payload),
};
