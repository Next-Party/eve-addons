/* Cópia do componente do NextParty (lib/confirm.ts): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
/**
 * Confirmação que exige digitar um texto — o nome da comunidade antes de excluí-la, por exemplo.
 * Compara sem espaços nas pontas e diferenciando maiúsculas: é uma trava contra o clique no
 * automático, e digitar o nome exato é o que prova a intenção.
 */
export function confirmationMatches(required: string | undefined, typed: string): boolean {
  if (!required) return true;
  return typed.trim() === required.trim();
}
