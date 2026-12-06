// Gera os dados do EVE que os addons usam (ADR 0080), em public/data (publicado como data/ ao lado das pastas dos addons): types.json, os itens do mercado (nome → id), para a
// busca do mercado e o desenho da nave nas builds; groups.json, as categorias do mercado (id → nome, categoria de cima e itens);
// systems.json, os sistemas com stargate (nome → segurança, como o jogo mostra), para completar o nome; e ships.json, as naves
// por classe (classe → id → nome), das maiores para as menores, para o D-scan. Rode quando o jogo mudar: npm run data
import { mkdir, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

/** Uma linha de tabela do SDE: o formato muda de tabela para tabela. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

async function* rows(table: string): AsyncGenerator<Row> {
  const response = await fetch(`https://sde.evetech.net/tranquility/latest/${table}.jsonl`);
  if (!response.ok || !response.body) throw new Error(`SDE respondeu ${response.status}`);
  for await (const line of createInterface({ input: Readable.fromWeb(response.body as ReadableStream), crlfDelay: Infinity })) yield JSON.parse(line) as Row;
}

const SHIP_CATEGORY = 6;
const classes = new Map<number, { name: string; mass: number; ships: Record<number, string> }>();
for await (const group of rows("groups")) if (group.categoryID === SHIP_CATEGORY) classes.set(group.groupID, { name: group.name.en, mass: 0, ships: {} });

const types: Record<string, number> = {};
const byGroup: Record<number, number[]> = {};
for await (const type of rows("types")) {
  const ship = classes.get(type.groupID);
  if (ship && type.published) {
    ship.mass = Math.max(ship.mass, type.mass ?? 0);
    ship.ships[type.typeID] = type.name.en;
  }
  if (!type.published || !type.marketGroupID) continue;
  types[type.name.en] = type.typeID;
  (byGroup[type.marketGroupID] ??= []).push(type.typeID);
}

const all: Record<string, [name: string, parent: number, items: number[]]> = {};
for await (const { _key, marketGroupID = _key, name, parentGroupID = 0 } of rows("marketGroups")) all[marketGroupID] = [name.en, parentGroupID, byGroup[marketGroupID] ?? []];
// Só as que têm item, nelas ou abaixo.
const groups: typeof all = {};
for (const id of Object.keys(all)) {
  if (all[id]![2].length > 0) for (let up: string | number = id; up && all[up] && !groups[up]; up = all[up]![1]) groups[up] = all[up]!;
}

const connected = new Set<number>();
for await (const gate of rows("mapStargates")) connected.add(gate.solarSystemID);
const systems: Record<string, string> = {};
for await (const { solarSystemID, name, securityStatus: value } of rows("mapSolarSystems")) {
  // A mesma conta de `eveSecurity` (shared/lib/eve-watch).
  if (connected.has(solarSystemID)) systems[name.en] = (value > 0 && value < 0.05 ? 0.1 : Math.round(value * 10) / 10).toFixed(1);
}

const ships = Object.fromEntries(
  [...classes.values()]
    .filter((ship) => ship.mass > 0)
    .sort((a, b) => b.mass - a.mass)
    .map((ship) => [ship.name, ship.ships]),
);

const folder = new URL("../public/data/", import.meta.url);
await mkdir(folder, { recursive: true });
for (const [file, data] of Object.entries({ types, groups, systems, ships })) {
  await writeFile(new URL(`${file}.json`, folder), JSON.stringify(data));
  console.log(`${file}: ${Object.keys(data).length}`);
}
