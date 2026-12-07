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

/** As builds que casam com a busca, por nave, nome, autor ou grupo, sem diferenciar maiúsculas. */
export function searchFits<T extends { ship: string; name: string; author: string; folder: string }>(fits: readonly T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  return fits.filter((fit) => `${fit.ship} ${fit.name} ${fit.author} ${fit.folder}`.toLowerCase().includes(term));
}

/**
 * A lista com que o painel abre: vazio são as builds da pessoa. Com a opção "do servidor", o último servidor escolhido
 * no painel, se ela ainda participa dele, ou o primeiro; sem servidor nenhum, as dela.
 */
export function startingList(choice: string, last: string | null, communities: readonly { id: string }[]): string {
  if (choice !== "server") return "";
  if (last && communities.some((community) => community.id === last)) return last;
  return communities[0]?.id ?? "";
}
