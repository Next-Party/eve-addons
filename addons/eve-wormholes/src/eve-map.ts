import type { EveMapLink } from "@shared/lib/queries-eve-tools";

/** Um sistema do mapa, com os wormholes que saem dele para os próximos. */
export interface EveMapNode {
  system: string;
  exits: { link: EveMapLink; node: EveMapNode }[];
}

const keyOf = (system: string) => system.trim().toLowerCase();

/**
 * Os wormholes em árvore, a partir dos sistemas a que nenhum outro leva. Cada wormhole aparece uma vez só, também num
 * círculo; destino vazio é um beco, nunca o mesmo lugar de outro vazio.
 */
export function buildChains(links: readonly EveMapLink[]): EveMapNode[] {
  const used = new Set<string>();
  const grow = (system: string): EveMapNode => {
    const exits = links.filter((link) => !used.has(link.id) && keyOf(link.from) === keyOf(system));
    for (const link of exits) used.add(link.id);
    return { system, exits: exits.map((link) => ({ link, node: keyOf(link.to) ? grow(link.to) : { system: "", exits: [] } })) };
  };
  const reached = new Set(links.map((link) => keyOf(link.to)));
  // Primeiro as pontas; o que sobrar é círculo, e começa do mais antigo.
  const roots = [...links.filter((link) => !reached.has(keyOf(link.from))), ...links];
  return roots.flatMap((link) => (used.has(link.id) ? [] : [grow(link.from)]));
}
