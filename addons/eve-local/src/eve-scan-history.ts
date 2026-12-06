import { useEffect } from "react";
import { create } from "zustand";
import { useEveIntel } from "@shared/lib/eve-intel";
import { EVE_THREATS, type EveScanned } from "@shared/lib/eve-threat";
import { onStorageChange } from "@shared/lib/storage-sync";

const KEY = "nextparty.eve-scan-history.v1";
const MAX_SCANS = 500;
/** No total: o espaço do navegador é um só para o site, e cada piloto ocupa uns 200 caracteres. */
const MAX_PILOTS = 10_000;
/** Copiar e apertar o atalho em seguida é a mesma análise. */
const SAME_SCAN_MS = 60_000;
const SAVE_MS = 1000;

/** Uma análise do ThreatScan, com o resultado daquela hora. */
export interface EveScanRecord {
  at: number;
  system: string | null;
  pilots: readonly EveScanned[];
}

/** A análise nova entra em cima. */
export function addScan(scans: readonly EveScanRecord[], scan: EveScanRecord): readonly EveScanRecord[] {
  let pilots = 0;
  return [scan, ...scans].slice(0, MAX_SCANS).filter((entry) => (pilots += entry.pilots.length) <= MAX_PILOTS);
}

/** As respostas que ainda faltavam na análise de cima. O que já tinha resposta não muda mais, nem com marca nova. */
export function fillScan(scans: readonly EveScanRecord[], pilots: readonly EveScanned[]): readonly EveScanRecord[] {
  const [top, ...rest] = scans;
  if (!top) return scans;
  const old = new Map(top.pilots.map((pilot) => [pilot.id, pilot]));
  if (!pilots.some((pilot) => pilot.stats && old.get(pilot.id)?.stats === null)) return scans;
  return [{ ...top, pilots: pilots.map((pilot) => (old.get(pilot.id)?.stats || !pilot.stats ? (old.get(pilot.id) ?? pilot) : pilot)) }, ...rest];
}

/** Só o que estiver inteiro. */
export function readScans(raw: string | null): EveScanRecord[] {
  try {
    const saved = JSON.parse(raw ?? "[]") as unknown;
    return (Array.isArray(saved) ? (saved as (Partial<EveScanRecord> | null)[]) : []).flatMap((scan) =>
      typeof scan?.at === "number" &&
      Number.isFinite(new Date(scan.at).getTime()) &&
      Array.isArray(scan.pilots) &&
      (scan.pilots as (Partial<EveScanned> | null)[]).every(
        (pilot) => typeof pilot?.id === "number" && typeof pilot.name === "string" && EVE_THREATS.some((threat) => threat === pilot.threat) && (pilot.stats === null || Array.isArray(pilot.stats?.roles)),
      )
        ? [{ at: scan.at, system: typeof scan.system === "string" ? scan.system : null, pilots: scan.pilots as EveScanned[] }]
        : [],
    );
  } catch {
    return [];
  }
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** As análises do ThreatScan, neste PC (ADR 0080). */
export const useEveScanHistory = create<{ scans: readonly EveScanRecord[] }>(() => ({ scans: readScans(typeof window === "undefined" ? null : stored()) }));

// Quem grava é a página que analisou (a de fundo, pelo atalho; a interface, pelo colado): a outra relê daqui.
onStorageChange(KEY, (raw) => useEveScanHistory.setState({ scans: readScans(raw) }));

let last: readonly string[] = [];
let saving: ReturnType<typeof setTimeout> | undefined;

/** Guarda a análise que está na tela. Lista vazia não grava nada. */
export function useRecordScan(names: readonly string[], pilots: readonly EveScanned[]): void {
  useEffect(() => {
    if (pilots.length === 0) return;
    const { scans } = useEveScanHistory.getState();
    const at = Date.now();
    const same = last === names || (at - (scans[0]?.at ?? 0) < SAME_SCAN_MS && last.join("\n") === names.join("\n"));
    last = names;
    const next = same ? fillScan(scans, pilots) : addScan(scans, { at, system: useEveIntel.getState().system, pilots });
    if (next === scans) return;
    useEveScanHistory.setState({ scans: next });
    // As respostas chegam de 10 em 10 pilotos: grava quando param.
    clearTimeout(saving);
    saving = setTimeout(() => {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Sem storage: vale só agora.
      }
    }, SAVE_MS);
  }, [names, pilots]);
}
