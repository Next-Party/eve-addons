import { create } from "zustand";
import type { DesktopEveLine } from "../host/desktop";
import { onStorageChange } from "./storage-sync";

export interface EveNearbySystem {
  system: string;
  jumps: number;
}

/** Um aviso de intel perto da pessoa, na rota dela ou de alguém da frota. `jumps` nulo: não dá para saber a distância. */
export interface EveIntelReport {
  id: string;
  system: string;
  jumps: number | null;
  speaker: string;
  text: string;
  at: number;
  /** "Limpo" (clr, clear): o sistema não tem mais ninguém. Tira os avisos de perigo dele e não toca som. */
  clear?: boolean;
}

/** Aviso mais velho que isto não ajuda mais. */
export const INTEL_TTL_MS = 60 * 60 * 1000;

/** Os degraus da idade que o aviso mostra, em minutos, do maior para o menor. */
const AGE_STEPS = [45, 30, 10, 5];

/** A idade que o aviso mostra, em minutos, num dos degraus; nula enquanto ele é novo. */
export function intelAge(at: number, now: number): number | null {
  const minutes = (now - at) / 60_000;
  return AGE_STEPS.find((step) => minutes >= step) ?? null;
}
const MAX_REPORTS = 10;

/** "Limpo" e pergunta citam o sistema sem haver ninguém nele. */
const NOT_A_THREAT = /\b(clr|clear|status|limpo)\b|\?\s*$/i;

/** "Limpo" afirmado (não pergunta): encerra os avisos do sistema. */
const CLEARED = /\b(clr|clear|limpo)\b/i;
const QUESTION = /\?\s*$/;

/**
 * O sistema próximo citado na mensagem; o mais perto, se houver mais de um. Vale o nome inteiro ou, nos nomes com
 * hífen, o começo com 3 letras ou mais e um número ("1DQ" para 1DQ1-A), se só um sistema próximo começa assim.
 */
export function matchSystem(text: string, nearby: readonly EveNearbySystem[]): EveNearbySystem | null {
  return NOT_A_THREAT.test(text) ? null : citedSystem(text, nearby);
}

/** O sistema que a mensagem diz que ficou limpo ("T5ZI-S clr"); nulo se não é isso. */
export function clearedSystem(text: string, nearby: readonly EveNearbySystem[]): EveNearbySystem | null {
  return CLEARED.test(text) && !QUESTION.test(text) ? citedSystem(text, nearby) : null;
}

function citedSystem(text: string, nearby: readonly EveNearbySystem[]): EveNearbySystem | null {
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

/** Os sistemas que faltam na rota vigiada, com os saltos até cada um. Fora dela, conta da origem. */
export function routeAhead(hops: readonly { system: string }[], current: string | null): EveNearbySystem[] {
  const at = Math.max(0, hops.findIndex((hop) => hop.system === current));
  return hops.slice(at).map(({ system }, jumps) => ({ system, jumps }));
}

/** O que está em volta de quem recebe um aviso: os vizinhos (até 10 saltos) e a rota adiante. */
export interface EveAround {
  nearby: readonly EveNearbySystem[];
  ahead: readonly EveNearbySystem[];
}

/** O que está em volta agora, atualizado por quem lê o intel (EveIntelWatch); vazio sem o addon de intel. */
export const alertAround: { current: EveAround } = { current: { nearby: [], ahead: [] } };

/**
 * O aviso de outra pessoa passa pelo alcance escolhido? Sem alcance, sem sistema no aviso ou sem saber onde a pessoa
 * está (mapa vazio), passa. Num sistema da rota, passa sempre; longe demais para o mapa de vizinhos, não.
 */
export function inAlertRange(system: string, alertJumps: number, around: EveAround): boolean {
  if (alertJumps === 0 || !system || around.nearby.length === 0) return true;
  const same = (entry: EveNearbySystem) => entry.system.toLowerCase() === system.toLowerCase();
  if (around.ahead.some(same)) return true;
  const near = around.nearby.find(same);
  return near !== undefined && near.jumps <= alertJumps;
}

/** As linhas que citam um sistema a até `maxJumps` saltos, ou em qualquer ponto da rota (`ahead`), viram avisos. */
export function readIntel(lines: readonly DesktopEveLine[], nearby: readonly EveNearbySystem[], maxJumps: number, now: number, ahead: readonly EveNearbySystem[] = []): EveIntelReport[] {
  const known = [...nearby, ...ahead.filter((hop) => !nearby.some(({ system }) => system === hop.system))];
  return lines.flatMap((line) => {
    // O mapa inteiro decide a abreviação; o corte da distância vem depois.
    const cleared = clearedSystem(line.text, known);
    const match = cleared ?? matchSystem(line.text, known);
    return match && (match.jumps <= maxJumps || ahead.some(({ system }) => system === match.system))
      ? [{ ...match, id: `${line.time}|${line.speaker}|${line.text}`, speaker: line.speaker, text: line.text, at: now, ...(cleared ? { clear: true } : {}) }]
      : [];
  });
}

const SETTINGS_KEY = "nextparty.eve-intel.v1";

interface Settings {
  channels: string[];
  maxJumps: number;
  /** Digitado pela pessoa; vale só sem o Local gravado pelo jogo. */
  manualSystem: string;
  /** Sistemas que avisam sem som. */
  muted: string[];
  /** O que os avisos à frota dizem; vazio usa o texto padrão. */
  helpText: string;
  suspectText: string;
  /** Avisar do ataque à própria nave e do asteroide esgotado. */
  attacked: boolean;
  depleted: boolean;
  /** Para onde vão os avisos rápidos e o relatório do ThreatScan: as redes de intel marcadas e os servidores. */
  sendNetworks: string[];
  sendGuild: boolean;
  /** Avisos recebidos de até tantos saltos; 0: qualquer distância. */
  alertJumps: number;
}

/** As distâncias que dá para escolher; a busca de vizinhos vai até 10 saltos. */
export const ALERT_JUMPS = [0, 3, 5, 10] as const;

const DEFAULTS: Settings = {
  channels: [],
  maxJumps: 5,
  manualSystem: "",
  muted: [],
  helpText: "",
  suspectText: "",
  attacked: false,
  depleted: false,
  // Nada marcado: ninguém avisa um grupo sem escolher.
  sendNetworks: [],
  sendGuild: false,
  alertJumps: 0,
};

function readSettings(): Settings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return {
      channels: Array.isArray(saved.channels) ? saved.channels.filter((channel) => typeof channel === "string") : [],
      maxJumps: typeof saved.maxJumps === "number" ? saved.maxJumps : DEFAULTS.maxJumps,
      manualSystem: typeof saved.manualSystem === "string" ? saved.manualSystem : "",
      muted: Array.isArray(saved.muted) ? saved.muted.filter((system) => typeof system === "string") : [],
      helpText: typeof saved.helpText === "string" ? saved.helpText : "",
      suspectText: typeof saved.suspectText === "string" ? saved.suspectText : "",
      attacked: saved.attacked === true,
      depleted: saved.depleted === true,
      sendNetworks: Array.isArray(saved.sendNetworks) ? saved.sendNetworks.filter((id) => typeof id === "string") : [],
      sendGuild: saved.sendGuild === true,
      alertJumps: ALERT_JUMPS.find((value) => value === saved.alertJumps) ?? 0,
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
    const { channels, maxJumps, manualSystem, muted, helpText, suspectText, attacked, depleted, sendNetworks, sendGuild, alertJumps } = get();
    try {
      window.localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ channels, maxJumps, manualSystem, muted, helpText, suspectText, attacked, depleted, sendNetworks, sendGuild, alertJumps }),
      );
    } catch {
      // Sem storage: vale só agora.
    }
  },
  setRead: (read) => set(read),
  addReports: (reports, now) =>
    set((state) => {
      // O mesmo aviso chega por cada comunidade em comum.
      const fresh = reports.filter((report) => !state.reports.some(({ id }) => id === report.id));
      // "Limpo" encerra o que havia daquele sistema.
      const cleared = new Set(fresh.filter((report) => report.clear).map((report) => report.system));
      const recent = [...fresh, ...state.reports.filter((report) => !cleared.has(report.system))].filter((report) => now - report.at < INTEL_TTL_MS).slice(0, MAX_REPORTS);
      return fresh.length === 0 && recent.length === state.reports.length ? state : { reports: recent };
    }),
  reset: () => {
    get().configure(DEFAULTS);
    set({ found: null, available: [], system: null, reports: [] });
  },
}));

// A interface muda a configuração; a página de fundo (e a do ThreatScan, que usa os destinos) relê na hora.
onStorageChange(SETTINGS_KEY, () => useEveIntel.setState(readSettings()));

/** Os nomes de piloto no que foi colado: a lista de membros (um por linha) ou a conversa ("[ hora ] Nome > texto"). */
export function parsePilots(text: string): string[] {
  const names = text.split(/\r?\n/).map((raw) => {
    const line = raw.replace(/^\uFEFF/, "").trim();
    return (/^\[[^\]]*\]\s*(.+?) > /.exec(line)?.[1] ?? line).trim();
  });
  return [...new Set(names)].filter((name) => name.length >= 3 && name.length <= 37 && name !== "EVE System");
}

/** Os canais que dá para marcar: os com log recente e os já escolhidos (o escolhido fica na lista, mesmo sem log hoje). */
export function intelChannelChoices(available: readonly string[], chosen: readonly string[]): string[] {
  return [...new Set([...available, ...chosen])].sort();
}

/** Marca o canal, ou desmarca se já estava. */
export function toggleIntelChannel(chosen: readonly string[], channel: string): string[] {
  return chosen.includes(channel) ? chosen.filter((item) => item !== channel) : [...chosen, channel];
}

/**
 * Silencia o sistema digitado. Sem diferença de maiúsculas: quem lê compara assim, e "jita" repetido de "Jita" só
 * ocuparia a lista.
 */
export function muteIntelSystem(muted: readonly string[], typed: string): string[] {
  const name = typed.trim();
  if (!name || muted.some((other) => other.toLowerCase() === name.toLowerCase())) return [...muted];
  return [...muted, name];
}

/** Os alertas que o painel sobre o jogo mostra: sem os "limpo" se a pessoa não quer, até `count`. */
export function shownIntelReports<T extends Pick<EveIntelReport, "clear">>(reports: readonly T[], showClear: boolean, count: number): T[] {
  return reports.filter((report) => showClear || !report.clear).slice(0, Math.max(0, count));
}
