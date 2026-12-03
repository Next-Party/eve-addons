"use client";

import { useEffect, useMemo, useState } from "react";
import { desktopEveScan } from "@/lib/desktop-bridge";
import { copiedPilots, rankPilots, scanSummary, useEveScanSettings } from "@/lib/eve-threat";
import { useEveWatch } from "@/lib/eve-watch";
import { toElectron, useOverlayShortcuts } from "@/lib/overlay-shortcuts";
import { type EvePilot, useEveLocalStats, useScanEveLocal } from "@/lib/queries-eve";

const NONE: EvePilot[] = [];
const CLEAR_SECONDS = 5;
/** A transição do HUD (`duration-1000`). */
const FADE_MS = 1000;

/** O atalho que analisa os nomes copiados do Local e mostra sobre o jogo por uns segundos (ADR 0080). Não desenha nada. */
export function EveLocalWatch() {
  const key = useOverlayShortcuts((state) => state.scan);
  const { marks, detailed, seconds, auto } = useEveScanSettings();
  const setLocal = useEveWatch((state) => state.setLocal);
  const { mutate, data, status, reset } = useScanEveLocal();
  // Cada aperto conta, mesmo com o mesmo resultado: o painel volta a aparecer.
  const [press, setPress] = useState<{ copied: boolean } | null>(null);

  useEffect(
    () =>
      desktopEveScan()?.listen([toElectron(key)], auto, (text, copied) => {
        const names = copiedPilots(text);
        // Ao copiar, um nome só pode ser qualquer coisa do jogo: o Local tem sempre mais gente.
        if (copied && names.length < 2) return;
        setPress({ copied });
        if (names.length > 0) mutate(names);
        else reset();
      }),
    [key, auto, mutate, reset],
  );

  const pilots = data ?? NONE;
  const ids = useMemo(() => pilots.map((pilot) => pilot.id), [pilots]);
  const stats = useEveLocalStats(ids);
  useEffect(() => {
    if (!press) return;
    // Ao copiar, uma lista que não era de pilotos não aparece.
    if (press.copied && pilots.length === 0) {
      if (status !== "pending") setLocal(null);
      return;
    }
    const result = { status, detailed, pilots: rankPilots(pilots, stats, marks), leaving: false };
    setLocal(result);
    if (status === "pending") return;
    const { threats, missing } = scanSummary(result.pilots);
    // Limpo, some logo. Recomeça a cada resposta: o tempo conta da última.
    const hold = detailed || threats.length > 0 || missing > 0 ? seconds : CLEAR_SECONDS;
    if (hold === 0) return;
    const fade = window.setTimeout(() => setLocal({ ...result, leaving: true }), hold * 1000);
    const hide = window.setTimeout(() => {
      setPress(null);
      setLocal(null);
    }, hold * 1000 + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, [press, status, detailed, seconds, pilots, stats, marks, setLocal]);
  useEffect(() => () => setLocal(null), [setLocal]);

  return null;
}
