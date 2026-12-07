import { type EveMark, mergeMarks, SCAN_SECONDS } from "@shared/lib/eve-threat";

/** A marca da própria pessoa para esse nome exato de piloto (as da guilda e as de corporação não contam aqui). */
export function ownMarkLevel(marks: readonly EveMark[], name: string): EveMark["level"] | null {
  return marks.find((mark) => mark.name.toLowerCase() === name.toLowerCase())?.level ?? null;
}

/**
 * Marcar pelo painel: o mesmo nível de novo desmarca (o botão funciona como liga e desliga); o outro nível troca a
 * marca. O motivo que já existia fica, para não perder o que a pessoa escreveu na interface.
 */
export function toggleMark(marks: readonly EveMark[], name: string, level: EveMark["level"]): EveMark[] {
  const current = marks.find((mark) => mark.name.toLowerCase() === name.toLowerCase());
  if (current?.level === level) return marks.filter((mark) => mark !== current);
  return mergeMarks(current ? marks.filter((mark) => mark !== current) : marks, [{ name: current?.name ?? name, level, note: current?.note ?? "" }]);
}

/** O próximo tempo na tela, em volta: 10, 20, 60 segundos e "até fechar" (0). */
export function nextScanSeconds(current: number): number {
  const index = SCAN_SECONDS.findIndex((value) => value === current);
  return SCAN_SECONDS[(index + 1) % SCAN_SECONDS.length]!;
}
