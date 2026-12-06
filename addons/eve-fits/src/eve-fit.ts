/** As builds por grupo, em ordem alfabética, e por último as que estão fora de grupo. */
export function groupFits<T extends { folder: string }>(fits: readonly T[]): [folder: string, fits: T[]][] {
  const groups = new Map<string, T[]>();
  for (const fit of fits) groups.set(fit.folder, [...(groups.get(fit.folder) ?? []), fit]);
  return [...groups].sort(([a], [b]) => Number(a === "") - Number(b === "") || a.localeCompare(b));
}

/** O nome da build fica na primeira linha dela, "[Nave, Nome]": assim ele vai junto ao colar no jogo. */
export function nameFit(eft: string, name: string): string {
  const clean = name.replace(/[[\]]/g, "").trim();
  return clean ? eft.replace(/^\s*\[([^,\]]+)[^\]]*\]/, (_header, ship: string) => `[${ship.trim()}, ${clean}]`) : eft;
}
