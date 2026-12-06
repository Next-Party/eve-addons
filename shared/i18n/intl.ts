import type { EveLocale } from "../host";
import { hostLocale } from "../host/page";

/**
 * Formatadores do `Intl` no idioma em uso (cópia dos de lib/i18n/intl.ts do NextParty, ADR 0082). Criar um
 * custa caro: cada (idioma, opções) é criado uma vez e reaproveitado.
 */

const dateFormats = new Map<string, Intl.DateTimeFormat>();
const numberFormats = new Map<string, Intl.NumberFormat>();
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();

export function dateTimeFormat(options: Intl.DateTimeFormatOptions, locale: EveLocale = hostLocale()): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    dateFormats.set(key, format);
  }
  return format;
}

export function numberFormat(options: Intl.NumberFormatOptions = {}, locale: EveLocale = hostLocale()): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberFormats.set(key, format);
  }
  return format;
}

export function relativeTimeFormat(options: Intl.RelativeTimeFormatOptions = { numeric: "auto" }, locale: EveLocale = hostLocale()): Intl.RelativeTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = relativeFormats.get(key);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, options);
    relativeFormats.set(key, format);
  }
  return format;
}
