import { type EveRoutePanel, type EveRouteSystem, leftHighSec } from "@shared/lib/eve-watch";
import type { EveRouteAnswer, EveRouteInput } from "@shared/lib/queries-eve";

/**
 * A rota vigiada como o painel mostra. Com a consulta falhando (`failed`, o motivo), a última resposta fica na tela, mas
 * deixa de valer como "ao vivo": o painel nunca diz que o caminho está livre com dado velho.
 */
export function routeState(watched: EveRouteInput | null, data: EveRouteAnswer | undefined, cited: unknown, failed: string | null): EveRoutePanel | null {
  if (!watched) return null;
  const hops = data?.hops;
  if (!hops) return { stops: watched.stops, jumps: 0, live: false, failed: failed ?? "", gates: [], systems: [], intel: [] };
  const intel = Array.isArray(cited) ? (cited as string[]).filter((system) => hops.some((hop) => hop.system === system)) : [];
  return {
    stops: watched.stops,
    jumps: hops.length - 1,
    live: data.live && failed === null,
    failed: failed ?? undefined,
    gates: hops.flatMap((hop) => hop.gates),
    avoided: data.avoided,
    outside: leftHighSec(hops, watched.highSec),
    wormholesDown: data.wormholesDown,
    systems: hops.map((hop): EveRouteSystem => ({
      name: hop.system,
      security: hop.security,
      alert: hop.gates.some((gate) => gate.camped) ? "camped" : intel.includes(hop.system) ? "intel" : hop.gates.length > 0 ? "kills" : null,
      wormhole: hop.wormhole,
    })),
    intel,
  };
}
