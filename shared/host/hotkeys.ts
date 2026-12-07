import { create } from "zustand";
import { type EveAddonShortcutsState, eveHost, type EveOverlayShortcutsState, type EveOverlayShortcutsStore, type EveRecorderInput, type EveRecorderState, type EveVoiceHotkeysStore, type OverlayShortcut } from "./index";

export type { OverlayShortcut } from "./index";

export const acceleratorKeys = (accelerator: string) => eveHost().hotkeys.acceleratorKeys(accelerator);
export const formatAccelerator = (accelerator: string) => eveHost().hotkeys.formatAccelerator(accelerator);

/** O gravador parado. É de quem hospeda: o mesmo valor que o `recorderStep` dele espera. */
export const IDLE_RECORDER: EveRecorderState = { pendingModifier: null };
export const recorderStep = (state: EveRecorderState, input: EveRecorderInput) => eveHost().hotkeys.recorderStep(state, input);

export const useVoiceHotkeysStore: EveVoiceHotkeysStore = (selector) => eveHost().hotkeys.useVoiceHotkeysStore(selector);

/** Os atalhos padrão de quem hospeda, lidos na hora: o "volta ao padrão" daqui e o dele não podem divergir. */
export const DEFAULT_OVERLAY_SHORTCUTS = new Proxy({} as Record<OverlayShortcut, string>, {
  get: (_target, id) => eveHost().hotkeys.defaultOverlayShortcuts[id as OverlayShortcut],
});

export const toElectron = (accelerator: string) => eveHost().hotkeys.toElectron(accelerator);

/** Os atalhos guardados por quem hospeda: o editor do addon e o dele mexem no mesmo lugar. */
export const useOverlayShortcuts: EveOverlayShortcutsStore = Object.assign(
  <Selected>(selector?: (state: EveOverlayShortcutsState) => Selected) => (selector ? eveHost().hotkeys.useOverlayShortcuts(selector) : eveHost().hotkeys.useOverlayShortcuts()),
  { getState: () => eveHost().hotkeys.useOverlayShortcuts.getState() },
) as EveOverlayShortcutsStore;

const NO_ADDON_SHORTCUTS = create<EveAddonShortcutsState>(() => ({ supported: false, keys: {}, defaults: {}, assign: () => undefined }));

/** Os atalhos do manifesto guardados por quem hospeda; o host que ainda não tem responde "sem lugar" (`supported` falso). */
export function useAddonShortcuts<Selected>(selector: (state: EveAddonShortcutsState) => Selected): Selected {
  const store = eveHost().hotkeys.useAddonShortcuts ?? NO_ADDON_SHORTCUTS;
  return store(selector);
}
