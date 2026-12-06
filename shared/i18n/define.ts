/* Cópia de lib/i18n/define.ts do NextParty (ADR 0082). */

/**
 * Um arquivo de catálogo por área do app (`messages/<área>.ts`), com os três idiomas lado a lado.
 * O português é a fonte e define as chaves; o TypeScript recusa inglês ou espanhol com chave
 * faltando ou sobrando. As frases seguem `format.ts` ({nome}, plural, select).
 *
 * ```ts
 * export default defineMessages({
 *   "pt-BR": { placeholder: "Conversar em {channel}" },
 *   en: { placeholder: "Message {channel}" },
 *   es: { placeholder: "Escribe en {channel}" },
 * });
 * ```
 */
export function defineMessages<const Source extends Record<string, string>>(catalog: {
  "pt-BR": Source;
  en: { [Key in keyof Source]: string };
  es: { [Key in keyof Source]: string };
}) {
  return catalog;
}
