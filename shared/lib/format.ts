import { t } from "../i18n";
import { dateTimeFormat, relativeTimeFormat } from "../i18n/intl";

/* Cópia do que o addon usa de lib/format.ts do NextParty (ADR 0082): datas no idioma em uso e a cor do avatar. */

const shortDateFormatter = () =>
  dateTimeFormat({
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
const fullFormatter = () =>
  dateTimeFormat({
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

interface RelativeStep {
  /** Limite superior, em segundos, para usar esta unidade. */
  readonly limit: number;
  readonly seconds: number;
  readonly unit: Intl.RelativeTimeFormatUnit;
}

const RELATIVE_STEPS: readonly RelativeStep[] = [
  { limit: 60, seconds: 1, unit: "second" },
  { limit: 3_600, seconds: 60, unit: "minute" },
  { limit: 86_400, seconds: 3_600, unit: "hour" },
  { limit: 604_800, seconds: 86_400, unit: "day" },
  { limit: 2_629_800, seconds: 604_800, unit: "week" },
  { limit: 31_557_600, seconds: 2_629_800, unit: "month" },
];

function parse(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "agora", "há 5 minutos", "em 2 dias" (no idioma em uso); acima de um ano cai para a data curta. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = parse(iso);
  if (!date) return "";

  // Negativo é passado, positivo é futuro — a convenção do Intl.RelativeTimeFormat.
  const deltaSeconds = (date.getTime() - now.getTime()) / 1000;
  const distance = Math.abs(deltaSeconds);

  if (distance < 45) return t("common.now");

  for (const step of RELATIVE_STEPS) {
    if (distance < step.limit) {
      return relativeTimeFormat().format(Math.round(deltaSeconds / step.seconds), step.unit);
    }
  }

  return shortDateFormatter().format(date);
}

/** Data e hora completas, para o title de uma mensagem. */
export function formatFullDateTime(iso: string): string {
  const date = parse(iso);
  return date ? fullFormatter().format(date) : "";
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter((part) => part.length > 0);
  if (parts.length === 0) return "?";

  // Percorre por code point: emoji e acentos compostos não podem ser cortados ao meio.
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? "") : "";

  return (first + last).toUpperCase();
}

/** Quantas cores de avatar o tema define (`--ui-avatar-0` a `--ui-avatar-9`). */
const AVATAR_COLORS = 10;

/** Cor estável para um id, do tema: o mesmo usuário sempre recebe o mesmo tom. */
export function colorFromId(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) | 0;
  }

  return `var(--ui-avatar-${Math.abs(hash) % AVATAR_COLORS})`;
}
