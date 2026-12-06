/**
 * O PvP dos pilotos do ThreatScan (ADR 0080), direto do PC da pessoa ao zKillboard: o limite é por IP, e pelo nosso
 * servidor todo mundo dividiria o mesmo.
 */
export interface EvePilotStats {
  id: number;
  kills: number;
  losses: number;
  /** 0 a 100; nulo para quem nunca apareceu no zKillboard. */
  danger: number | null;
  /** Os tipos de nave que importam (Recon, Cyno…) nos últimos 90 dias, do mais perigoso. */
  roles: string[];
}

export interface EvePilotDetails {
  /** As naves dos últimos 90 dias: quantas destruiu com ela e quantas dela perdeu. */
  ships: { typeId: number; kills: number; losses: number }[];
  /** Onde mais destruiu nos últimos 7 dias. */
  systems: string[];
  /** A hora do EVE em que começam as 4 horas em que ele mais joga; nula sem dados bastantes. */
  activeFrom: number | null;
}

/** Oito pedidos por segundo, nesta página inteira. */
const PACE_MS = 125;
/** Quanto parar depois de uma recusa. */
const PAUSE_MS = 10 * 60_000;
const TIMEOUT_MS = 10_000;

let nextAt = 0;
let pausedUntil = 0;

export async function fetchEvePilot(id: number): Promise<{ stats: EvePilotStats; details: EvePilotDetails }> {
  const at = Math.max(Date.now(), nextAt);
  nextAt = at + PACE_MS;
  await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
  if (Date.now() < pausedUntil) throw new Error("zkillboard_paused");
  const response = await fetch(`https://zkillboard.com/api/stats/characterID/${id}/kills/`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 403 || response.status === 429) pausedUntil = Date.now() + PAUSE_MS;
  if (!response.ok) throw new Error(`zkillboard_${response.status}`);
  const row: unknown = await response.json();
  return { stats: readStats(id, row, new Date()), details: readDetails(row) };
}

/** O teto de quem não destruiu nada há 3 meses: abaixo do vermelho (`threatOf`). */
const INACTIVE_MAX = 59;
/** Naves e sistemas nos detalhes. */
const MAX_DETAILS = 5;
/** O tamanho do horário em que o piloto mais joga. */
export const ACTIVE_HOURS = 4;
/** Com menos registros que isto, o horário seria um chute. */
const MIN_ACTIVITY = 10;

/** Grupos de nave dos dados do jogo, do mais para o menos perigoso, e quanto cada um pesa na nota. */
const ROLES: readonly (readonly [role: string, danger: number, groups: readonly number[]])[] = [
  ["Titan", 1, [30]],
  ["Super", 1, [659]],
  ["Recon", 1, [833, 906]],
  ["Black Ops", 1, [898]],
  ["Marauder", 1, [900]],
  // Naves que levam cyno; as de cima que também levam ganham os dois.
  ["Cyno", 0, [833, 898, 834, 830, 1202, 1283]],
  ["Dread", 0.7, [485, 4594]],
  ["HIC", 0.7, [894]],
  ["Dictor", 0.5, [541]],
  ["Bomber", 0.7, [834]],
  ["Carrier", 0.5, [547, 5120]],
  ["FAX", 0.5, [1538]],
  ["T3C", 0.5, [963]],
  ["Command", 0.5, [540]],
  ["Logi", 0, [832]],
];

const field = (row: unknown, name: string): unknown => (typeof row === "object" && row !== null ? (row as Record<string, unknown>)[name] : undefined);
const number = (row: unknown, name: string): number => {
  const value = field(row, name);
  return typeof value === "number" ? value : 0;
};
/** O zKillboard manda lista ou objeto por chave; vazio, pode ser qualquer um dos dois, ou nulo. */
const items = (row: unknown, name: string): unknown[] => {
  const value = field(row, name);
  return typeof value === "object" && value !== null ? Object.values(value) : [];
};
const saturate = (value: number, scale: number) => 1 - Math.exp(-value / scale);

/**
 * A nota de perigo. Os fatores e pesos são os do telescope-app (MIT, © eve-telescope,
 * https://github.com/eve-telescope/telescope-app), simplificados.
 */
export function readStats(id: number, row: unknown, now: Date): EvePilotStats {
  const kills = number(row, "shipsDestroyed");
  const losses = number(row, "shipsLost");
  const flown = new Set(items(row, "topShips").map((ship) => number(ship, "groupID")));
  const roles = ROLES.filter(([, , groups]) => groups.some((group) => flown.has(group)));
  let danger: number | null = null;
  if (kills + losses > 0) {
    const recent = items(row, "months")
      .filter((month) => {
        const age = (now.getUTCFullYear() - number(month, "year")) * 12 + now.getUTCMonth() + 1 - number(month, "month");
        return age >= 0 && age < 3;
      })
      .reduce<number>((sum, month) => sum + number(month, "shipsDestroyed"), 0);
    // Poucas naves destruídas não provam nada sobre o grupo e os alvos.
    const proven = saturate(kills, 20);
    const smallGang = Math.max(1 / Math.sqrt(Math.max(1, number(row, "avgGangSize"))), Math.min(1, (number(row, "soloKills") / Math.max(1, kills)) * 4));
    const score =
      0.4 * smallGang * proven +
      0.2 * Math.min(1, Math.log10(kills + 1) / 3.5) +
      0.15 * saturate(recent, 40) +
      0.11 * Math.min(1, Math.max(0, ((kills + 5) / (kills + losses + 10) - 0.4) / 0.55)) +
      0.07 * Math.max(0, ...roles.map(([, weight]) => weight)) +
      (0.07 * number(row, "dangerRatio") * proven) / 100;
    danger = Math.min(Math.round(score * 100), recent > 0 ? 100 : INACTIVE_MAX);
  }
  return { id, kills, losses, danger, roles: roles.map(([role]) => role) };
}

export function readDetails(row: unknown): EvePilotDetails {
  const ships = items(row, "topShips")
    .map((ship) => ({ typeId: number(ship, "shipTypeID"), kills: number(ship, "kills"), losses: number(ship, "losses") }))
    .sort((a, b) => b.kills + b.losses - a.kills - a.losses)
    .slice(0, MAX_DETAILS);
  const systems = items(row, "topLists")
    .filter((list) => field(list, "type") === "solarSystem")
    .flatMap((list) => items(list, "values"))
    .map((system) => field(system, "solarSystemName"))
    .filter((name) => typeof name === "string")
    .slice(0, MAX_DETAILS);
  // Um objeto por dia da semana, com a contagem de cada hora.
  const activity = field(row, "activity");
  const hours = Array.from({ length: 24 }, (_, hour) => Array.from({ length: 7 }, (_, day) => number(field(activity, `${day}`), `${hour}`)).reduce((a, b) => a + b, 0));
  const windows = hours.map((_, start) => Array.from({ length: ACTIVE_HOURS }, (_, hour) => hours[(start + hour) % 24] ?? 0).reduce((a, b) => a + b, 0));
  const enough = hours.reduce((a, b) => a + b, 0) >= MIN_ACTIVITY;
  return { ships, systems, activeFrom: enough ? windows.indexOf(Math.max(...windows)) : null };
}
