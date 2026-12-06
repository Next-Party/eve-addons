import { useCallback } from "react";
import type { EveLocale } from "../host";
import { hostLocale, useHostLocale } from "../host/page";
import { formatMessage, type MessageValues } from "./format";
import { CATALOG, type MessageKey, type Namespace } from "./messages";

/**
 * Os idiomas do addon do EVE (ADR 0082): as frases vêm com o pacote, e o idioma em uso é o de quem
 * hospeda. Em componente, `const t = useT();`; fora do React, `t("…")`.
 */

export type { MessageKey } from "./messages";
export type { MessageValues } from "./format";

/** A frase de uma chave num idioma. Falta no idioma: cai no português; falta em português: a própria chave. */
export function translate(locale: EveLocale, key: MessageKey, values?: MessageValues): string {
  const dot = key.indexOf(".");
  const table = CATALOG[key.slice(0, dot) as Namespace] as Record<EveLocale, Record<string, string | undefined>>;
  const id = key.slice(dot + 1);
  const source = table[locale]?.[id] ?? table["pt-BR"][id] ?? key;
  return formatMessage(source, values, locale);
}

export type Translator = (key: MessageKey, values?: MessageValues) => string;

/** O idioma em uso; redesenha quando muda. */
export function useLocale(): EveLocale {
  return useHostLocale();
}

/** `t("eve.layoutTitle")` no idioma em uso; redesenha quando o idioma muda. */
export function useT(): Translator {
  const locale = useLocale();
  return useCallback((key: MessageKey, values?: MessageValues) => translate(locale, key, values), [locale]);
}

/** A frase no idioma em uso agora (fora do React). Em componente, prefira `useT()`: ele redesenha. */
export function t(key: MessageKey, values?: MessageValues): string {
  return translate(hostLocale(), key, values);
}
