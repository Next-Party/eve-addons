"use client";

import { create } from "zustand";
import type { EvePilot, EvePilotStats, EveStanding } from "./queries-eve";

/** Do mais para o menos perigoso; `safe` é quem a pessoa marcou como amigo. */
export const EVE_THREATS = ["high", "medium", "low", "unknown", "safe"] as const;
export type EveThreat = (typeof EVE_THREATS)[number];

export const THREAT_COLOR: Record<EveThreat, string> = {
  high: "text-danger-400",
  medium: "text-warning-400",
  low: "text-success-400",
  unknown: "text-ink-300",
  safe: "text-brand-400",
};

/** Um jogador, corporação ou aliança que a pessoa marcou, pelo nome, e por quê. */
export interface EveMark {
  name: string;
  level: "high" | "safe";
  note: string;
}

/** Um piloto analisado, como o painel sobre o jogo mostra. */
export interface EveScanned extends EvePilot {
  threat: EveThreat;
  stats: EvePilotStats | null;
  /** O motivo da marca que decidiu a cor. */
  note: string;
}

const sameName = (a: string | null, b: string) => a?.toLowerCase() === b.toLowerCase();

/** A marca que vale: a do próprio jogador; depois, entre a corporação e a aliança, a de ameaça. */
export function markOf(pilot: EvePilot, marks: readonly EveMark[]): EveMark | undefined {
  const group = marks.filter((mark) => sameName(pilot.corporation, mark.name) || sameName(pilot.alliance, mark.name));
  return marks.find((mark) => sameName(pilot.name, mark.name)) ?? group.find((mark) => mark.level === "high") ?? group[0];
}

/** A marca da pessoa vence o histórico. */
export function threatOf(pilot: EvePilot, stats: EvePilotStats | undefined, marks: readonly EveMark[]): EveThreat {
  const mark = markOf(pilot, marks);
  if (mark) return mark.level;
  const danger = stats?.danger;
  if (danger == null) return "unknown";
  return danger >= 70 ? "high" : danger >= 40 ? "medium" : "low";
}

/** Os analisados, os mais perigosos primeiro. */
export function rankPilots(pilots: readonly EvePilot[], stats: ReadonlyMap<number, EvePilotStats>, marks: readonly EveMark[]): EveScanned[] {
  return pilots
    .map((pilot) => ({ ...pilot, threat: threatOf(pilot, stats.get(pilot.id), marks), stats: stats.get(pilot.id) ?? null, note: markOf(pilot, marks)?.note ?? "" }))
    .sort((a, b) => EVE_THREATS.indexOf(a.threat) - EVE_THREATS.indexOf(b.threat) || (b.stats?.danger ?? -1) - (a.stats?.danger ?? -1) || a.name.localeCompare(b.name));
}

/** As marcas novas entram por cima das de mesmo nome. */
export function mergeMarks(marks: readonly EveMark[], added: readonly EveMark[]): EveMark[] {
  const byName = new Map([...marks, ...added].map((mark) => [mark.name.toLowerCase(), mark]));
  return [...byName.values()];
}

/** Uma por linha, para mandar a outra pessoa: `- Nome | motivo` é ameaça, `+ Nome` é amigo. */
export function marksToText(marks: readonly EveMark[]): string {
  return marks.map(({ name, level, note }) => `${level === "high" ? "-" : "+"} ${name}${note ? ` | ${note}` : ""}`).join("\n");
}

/** O que `marksToText` escreve; linha de outro jeito é pulada. */
export function marksFromText(text: string): EveMark[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const [, sign, name, note = ""] = /^\s*([+-])\s*([^|]{1,64}?)\s*(?:\|\s*(.{0,80}?)\s*)?$/.exec(line) ?? [];
    return name ? [{ name, level: sign === "-" ? ("high" as const) : ("safe" as const), note }] : [];
  });
}

/** Os standings do jogo: negativo é ameaça, positivo é amigo. */
export function marksFromStandings(standings: readonly EveStanding[]): EveMark[] {
  return standings.map(({ name, standing }) => ({ name, level: standing < 0 ? "high" : "safe", note: `Standing ${standing > 0 ? "+" : ""}${standing}` }));
}

/** Só quem preocupa, e quantos ainda estão sem resposta do zKillboard: com algum, não dá para dizer que está limpo. */
export function scanSummary(pilots: readonly EveScanned[]): { threats: EveScanned[]; missing: number } {
  return {
    threats: pilots.filter(({ threat }) => threat === "high" || threat === "medium"),
    missing: pilots.filter(({ threat, stats }) => threat === "unknown" && !stats).length,
  };
}

/**
 * Os nomes copiados do Local (um por linha). Uma linha que não pode ser nome de piloto e nada sai: o atalho lê o que
 * estiver copiado, e pode ser outra coisa.
 */
export function copiedPilots(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.every((line) => /^[a-z0-9][a-z0-9' -]{1,35}[a-z0-9'-]$/i.test(line)) ? [...new Set(lines)] : [];
}

const KEY = "nextparty.eve-scan.v1";
/** Segundos na tela; 0 fica até a próxima análise. */
export const SCAN_SECONDS = [10, 20, 60, 0] as const;

interface Settings {
  marks: EveMark[];
  /** Todos, com aliança e perigo; senão, só as ameaças. */
  detailed: boolean;
  seconds: number;
  /** Analisa ao copiar no jogo; senão, só com o atalho. */
  auto: boolean;
}

export function readScanSettings(raw: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    saved = (JSON.parse(raw ?? "{}") as typeof saved | null) ?? {};
  } catch {
    // Estragado: vale o padrão.
  }
  const marks = (Array.isArray(saved.marks) ? (saved.marks as (Partial<EveMark> | null)[]) : []).flatMap((mark) =>
    typeof mark?.name === "string" && (mark.level === "high" || mark.level === "safe") ? [{ name: mark.name, level: mark.level, note: typeof mark.note === "string" ? mark.note : "" }] : [],
  );
  return { marks, detailed: saved.detailed === true, seconds: SCAN_SECONDS.find((value) => value === saved.seconds) ?? 10, auto: saved.auto !== false };
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** As marcas e o jeito do painel do Local, neste PC (ADR 0080). */
export const useEveScanSettings = create<Settings & { change: (change: Partial<Settings>) => void }>((set, get) => ({
  ...readScanSettings(typeof window === "undefined" ? null : stored()),
  change: (change) => {
    set(change);
    const { marks, detailed, seconds, auto } = get();
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ marks, detailed, seconds, auto }));
    } catch {
      // Sem storage: vale só agora.
    }
  },
}));
