import type { EveMapChange, EveMapLink } from "@shared/lib/queries-eve-tools";
import { findWormhole } from "./eve-wormholes";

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

/** O que a pessoa anota de um wormhole, no painel ou na interface. */
export interface EveMapNote {
  from: string;
  signature: string;
  type: string;
  to: string;
}

/** A anotação pronta para o mapa: sem destino digitado, vale a classe que o código diz, e a vida vem do código. */
export function mapAddition(note: EveMapNote): Extract<EveMapChange, { kind: "add" }> {
  const kind = findWormhole(note.type);
  return { kind: "add", ...note, to: note.to.trim() || kind?.[0] || "", hours: kind?.[1] ?? null };
}

/** A massa seguinte a cada clique: estável, reduzida, crítica e de volta a estável. */
export function nextMass(mass: number): number {
  return (mass + 1) % 3;
}
