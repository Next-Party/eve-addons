"use client";

import { create } from "zustand";
import type { DesktopEveLine } from "./desktop-bridge";

export interface EveNearbySystem {
  system: string;
  jumps: number;
}

/** Um aviso de intel perto da pessoa. */
export interface EveIntelReport extends EveNearbySystem {
  id: string;
  speaker: string;
  text: string;
  at: number;
}

/** Aviso mais velho que isto não ajuda mais. */
export const INTEL_TTL_MS = 10 * 60 * 1000;
const MAX_REPORTS = 10;

/** "Limpo" e pergunta citam o sistema sem haver ninguém nele. */
const NOT_A_THREAT = /\b(clr|clear|status|limpo)\b|\?\s*$/i;

/**
 * O sistema próximo citado na mensagem; o mais perto, se houver mais de um. Vale o nome inteiro ou, nos nomes com
 * hífen, o começo com 3 letras ou mais e um número ("1DQ" para 1DQ1-A), se só um sistema próximo começa assim.
 */
export function matchSystem(text: string, nearby: readonly EveNearbySystem[]): EveNearbySystem | null {
  if (NOT_A_THREAT.test(text)) return null;
  const plain = ` ${text.toLowerCase().replace(/[*,.;:!()[\]>]/g, " ").replace(/\s+/g, " ")} `;
  const short = plain.split(" ").filter((word) => word.length >= 3 && /\d/.test(word));
  return nearby.reduce<EveNearbySystem | null>((best, entry) => {
    const name = entry.system.toLowerCase();
    const cited =
      plain.includes(` ${name} `) ||
      (name.includes("-") &&
        short.some((word) => name.startsWith(word) && nearby.filter((other) => other.system.toLowerCase().startsWith(word)).length === 1));
    return cited && (!best || entry.jumps < best.jumps) ? entry : best;
  }, null);
}

/** As linhas que citam um sistema a até `maxJumps` saltos viram avisos. */
export function readIntel(lines: readonly DesktopEveLine[], nearby: readonly EveNearbySystem[], maxJumps: number, now: number): EveIntelReport[] {
  return lines.flatMap((line) => {
    // O mapa inteiro decide a abreviação; o corte da distância vem depois.
    const match = matchSystem(line.text, nearby);
    return match && match.jumps <= maxJumps
      ? [{ ...match, id: `${line.time}|${line.speaker}|${line.text}`, speaker: line.speaker, text: line.text, at: now }]
      : [];
  });
}

const SETTINGS_KEY = "nextparty.eve-intel.v1";

interface Settings {
  channels: string[];
  maxJumps: number;
  /** Digitado pela pessoa; vale só sem o Local gravado pelo jogo. */
  manualSystem: string;
}

const DEFAULTS: Settings = { channels: [], maxJumps: 5, manualSystem: "" };

function readSettings(): Settings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return {
      channels: Array.isArray(saved.channels) ? saved.channels.filter((channel) => typeof channel === "string") : [],
      maxJumps: typeof saved.maxJumps === "number" ? saved.maxJumps : DEFAULTS.maxJumps,
      manualSystem: typeof saved.manualSystem === "string" ? saved.manualSystem : "",
    };
  } catch {
    return DEFAULTS;
  }
}

interface EveIntel extends Settings {
  /** A pasta de logs existe; nulo antes da primeira leitura. */
  found: boolean | null;
  available: string[];
  system: string | null;
  reports: EveIntelReport[];
  configure: (change: Partial<Settings>) => void;
  setRead: (read: Pick<EveIntel, "found" | "available" | "system">) => void;
  /** Junta os avisos novos e tira os vencidos. */
  addReports: (reports: EveIntelReport[], now: number) => void;
  reset: () => void;
}

/** Os canais de intel escolhidos neste PC e os avisos recentes (ADR 0080). A conversa não sai do PC. */
export const useEveIntel = create<EveIntel>((set, get) => ({
  ...(typeof window === "undefined" ? DEFAULTS : readSettings()),
  found: null,
  available: [],
  system: null,
  reports: [],
  configure: (change) => {
    set(change);
    const { channels, maxJumps, manualSystem } = get();
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ channels, maxJumps, manualSystem }));
    } catch {
      // Sem storage: vale só agora.
    }
  },
  setRead: (read) => set(read),
  addReports: (reports, now) =>
    set((state) => {
      const recent = [...reports, ...state.reports].filter((report) => now - report.at < INTEL_TTL_MS).slice(0, MAX_REPORTS);
      return reports.length === 0 && recent.length === state.reports.length ? state : { reports: recent };
    }),
  reset: () => {
    get().configure(DEFAULTS);
    set({ found: null, available: [], system: null, reports: [] });
  },
}));

/** Os nomes de piloto no que foi colado: a lista de membros (um por linha) ou a conversa ("[ hora ] Nome > texto"). */
export function parsePilots(text: string): string[] {
  const names = text.split(/\r?\n/).map((raw) => {
    const line = raw.replace(/^﻿/, "").trim();
    return (/^\[[^\]]*\]\s*(.+?) > /.exec(line)?.[1] ?? line).trim();
  });
  return [...new Set(names)].filter((name) => name.length >= 3 && name.length <= 37 && name !== "EVE System");
}
