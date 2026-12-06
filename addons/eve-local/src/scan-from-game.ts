import { create } from "zustand";

/** A análise na interface veio do atalho no jogo (pela página de fundo), não do texto colado aqui. */
export const useScanFromGame = create<{ fromGame: boolean }>(() => ({ fromGame: false }));
