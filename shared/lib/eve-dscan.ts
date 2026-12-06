/** Uma linha copiada do D-scan: id do tipo, nome da nave, tipo e distância, separados por tab. */
const ROW = /^(\d+)\t[^\t]*\t([^\t]+)\t/;

export interface EveDscanRow {
  typeId: number;
  type: string;
}

/** As naves de uma classe, as mais numerosas primeiro. */
export interface EveDscanClass {
  name: string;
  count: number;
  ships: [type: string, count: number][];
}

/** O D-scan copiado do jogo; nulo se o texto é outra coisa. */
export function parseDscan(text: string): EveDscanRow[] | null {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const rows = lines.flatMap((line) => {
    const [, id, type] = ROW.exec(line) ?? [];
    return id && type ? [{ typeId: Number(id), type: type.trim() }] : [];
  });
  return rows.length > 0 && rows.length === lines.length ? rows : null;
}

/** Só as naves, na ordem de `classes`: das maiores para as menores. */
export function countShips(rows: readonly EveDscanRow[], classes: Record<string, Record<string, string>>): EveDscanClass[] {
  return Object.entries(classes).flatMap(([name, known]) => {
    const found = rows.filter((row) => known[row.typeId] !== undefined);
    const ships = new Map<string, number>();
    for (const { type } of found) ships.set(type, (ships.get(type) ?? 0) + 1);
    return found.length > 0 ? [{ name, count: found.length, ships: [...ships].sort((a, b) => b[1] - a[1]) }] : [];
  });
}
