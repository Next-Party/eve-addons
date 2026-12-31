import { type EveGate, type EveSystem, GateWatch } from "./gate-watch.ts";
import { type Fetch, request, textChunks } from "./http-client.ts";

const STATIC_DATA = "https://sde.evetech.net/tranquility/latest/";
const MAX_BYTES = 64 * 1024 * 1024;

interface SystemRow {
  solarSystemID: number;
  name: { en: string };
  securityStatus: number;
}

interface GateRow {
  solarSystemID: number;
  destination: { solarSystemID: number };
  position: { x: number; y: number; z: number };
}

/** Uma tabela dos dados estáticos oficiais, uma linha de JSON por vez. */
async function* rows<T>(fetcher: Fetch, table: string): AsyncGenerator<T> {
  const response = await request(fetcher, `${STATIC_DATA}${table}.jsonl`, { timeoutMs: 60_000 });
  if (!response.ok) throw new Error(`${table}: ${response.status}`);
  let rest = "";
  for await (const chunk of textChunks(response, MAX_BYTES)) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
  }
  if (rest.trim()) yield JSON.parse(rest) as T;
}

/** O mapa de stargates do jogo, lido uma vez por processo. */
export async function loadMap(fetcher: Fetch): Promise<GateWatch> {
  const systems: EveSystem[] = [];
  for await (const row of rows<SystemRow>(fetcher, "mapSolarSystems")) systems.push({ id: row.solarSystemID, name: row.name.en, security: row.securityStatus });
  const gates: EveGate[] = [];
  for await (const row of rows<GateRow>(fetcher, "mapStargates")) gates.push({ systemId: row.solarSystemID, toSystemId: row.destination.solarSystemID, ...position(row.position) });
  if (systems.length === 0 || gates.length === 0) throw new Error("os dados estáticos vieram vazios");
  return new GateWatch(systems, gates);
}

const position = ({ x, y, z }: GateRow["position"]) => ({ x, y, z });
