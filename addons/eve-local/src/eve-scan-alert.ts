import { decodeAddonPayload, encodeAddonPayload } from "./addons";
import { type EveScanned, topRoles } from "@shared/lib/eve-threat";

/** O id do ThreatScan no canal dos addons (ADR 0049), que leva o aviso a quem está na mesma sala de voz. */
export const SCAN_ALERT_ID = "b7c0a1de-6d5e-4f0b-9a55-3c1f7e2d9e80";

/** Cabe no teto do canal mesmo com os nomes e motivos mais compridos. */
const MAX_PILOTS = 30;

export interface EveScanAlert {
  system: string | null;
  /** Ameaças na análise, mesmo as que não couberam em `pilots`. */
  count: number;
  total: number;
  pilots: EveScanned[];
}

export function encodeScanAlert(system: string | null, threats: readonly EveScanned[], total: number): string | null {
  return encodeAddonPayload({ system, count: threats.length, total, pilots: threats.slice(0, MAX_PILOTS).map(({ id, name, threat, note, stats }) => ({ id, name, threat, note: [...topRoles(stats), note].filter(Boolean).join(" · ") })) });
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

/** O aviso vem de outra pessoa: só passa o que estiver no formato. */
export function readScanAlert(payload: unknown): EveScanAlert | null {
  const data = decodeAddonPayload(payload) as Partial<Record<keyof EveScanAlert, unknown>> | null | undefined;
  if (!data || !Array.isArray(data.pilots) || typeof data.count !== "number" || typeof data.total !== "number") return null;
  const pilots = (data.pilots as (Partial<EveScanned> | null)[]).slice(0, MAX_PILOTS).flatMap((pilot) => {
    const threat = (["high", "medium"] as const).find((level) => level === pilot?.threat);
    const name = text(pilot?.name, 40);
    return threat && name && typeof pilot?.id === "number" ? [{ id: pilot.id, name, corporation: null, alliance: null, threat, stats: null, note: text(pilot.note, 110) }] : [];
  });
  return pilots.length > 0 ? { system: text(data.system, 40) || null, count: data.count, total: data.total, pilots } : null;
}
