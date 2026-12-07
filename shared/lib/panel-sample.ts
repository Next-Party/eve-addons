import type { EvePanelSample } from "./eve-watch";
import type { EveFit, EveMapLink } from "./queries-eve-tools";

/** Uma rota, intel e um Local de exemplo, com nomes de pilotos inventados: para a prévia dos painéis e o modo de desenvolvimento. */
export function eveSampleState(now: number): EvePanelSample {
  const minutesAgo = (minutes: number) => now - minutes * 60_000;
  return {
    route: {
      stops: ["Jita", "Amarr"],
      jumps: 9,
      live: true,
      gates: [{ system: "Niarja", security: 0.5, to: "Madirmilire", kills: 4, lastKillAt: new Date(minutesAgo(6)).toISOString(), camped: true }],
      systems: [
        { name: "Jita", security: 0.9, alert: null },
        { name: "Perimeter", security: 1, alert: null },
        { name: "Urlen", security: 0.9, alert: null },
        { name: "Sirppala", security: 0.8, alert: null },
        { name: "Inaro", security: 0.7, alert: null },
        { name: "Kaaputenen", security: 0.6, alert: "intel" },
        { name: "Niarja", security: 0.5, alert: "camped" },
        { name: "Madirmilire", security: 0.6, alert: null },
        { name: "Ashab", security: 0.7, alert: null },
        { name: "Amarr", security: 1, alert: null },
      ],
      intel: ["Kaaputenen"],
    },
    intel: [
      { id: "sample-1", system: "Kaaputenen", jumps: 2, text: "+3 neut gate", at: minutesAgo(1) },
      { id: "sample-2", system: "Urlen", jumps: 5, text: "clr", at: minutesAgo(4), clear: true },
    ],
    local: {
      status: "success",
      detailed: false,
      leaving: false,
      pilots: [
        { id: 1, name: "Vex Arcturus", corporation: "Sample Corp", alliance: null, threat: "high", stats: { id: 1, kills: 812, losses: 40, danger: 92, roles: ["Recon", "Cyno"] }, note: "" },
        { id: 2, name: "Mira Solenne", corporation: "Sample Corp", alliance: null, threat: "medium", stats: { id: 2, kills: 120, losses: 60, danger: 55, roles: ["Interdictor"] }, note: "" },
        { id: 3, name: "Odo Fenwick", corporation: "Miners United", alliance: null, threat: "low", stats: { id: 3, kills: 2, losses: 9, danger: 5, roles: [] }, note: "" },
        { id: 4, name: "Lia Brandt", corporation: "Friends", alliance: null, threat: "safe", stats: null, note: "" },
      ],
    },
  };
}

/** Builds de exemplo para a prévia do painel de builds: naves reais, nomes e autores inventados. */
export function eveSampleFits(now: number): EveFit[] {
  const fit = (id: string, ship: string, name: string, author: string, folder: string, modules: string[]): EveFit => ({
    id,
    ship,
    name,
    author,
    folder,
    canDelete: false,
    createdAt: new Date(now).toISOString(),
    eft: [`[${ship}, ${name}]`, ...modules].join("\n"),
  });
  return [
    fit("sample-1", "Rifter", "Tackle", "Vex Arcturus", "PvP", ["Damage Control II", "Warp Scrambler II", "Stasis Webifier II", "200mm AutoCannon II"]),
    fit("sample-2", "Heron", "Exploração", "Mira Solenne", "", ["Data Analyzer I", "Relic Analyzer I", "Core Probe Launcher I"]),
    fit("sample-3", "Venture", "Mineração", "Odo Fenwick", "", ["Miner II", "Miner II", "Mining Laser Upgrade I"]),
  ];
}

/** Um mapa de wormholes de exemplo para a prévia do painel do mapa: códigos reais, sistemas e assinaturas inventados. */
export function eveSampleMap(now: number): EveMapLink[] {
  const closes = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
  return [
    { id: "sample-1", from: "J123456", to: "J104523", signature: "ABC-123", type: "H296", mass: 0, expiresAt: closes(20) },
    { id: "sample-2", from: "J104523", to: "Thera", signature: "KLM-452", type: "Q063", mass: 1, expiresAt: closes(9) },
    { id: "sample-3", from: "J123456", to: "Hek", signature: "XYZ-870", type: "B274", mass: 2, expiresAt: closes(3) },
  ];
}
