import type { EvePanelSample } from "./eve-watch";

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
