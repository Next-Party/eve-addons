import type { AddonShortcut } from "../../vendor/overlay-kit/src/atalhos.ts";
import { declaredShortcuts } from "../host/declared-shortcuts";
import { useAddonShortcuts, useOverlayShortcuts } from "../host/hotkeys";
import type { EveAddonShortcutsState, OverlayShortcut } from "../host/index";
import { FALLBACK_SHORTCUTS } from "../host/keys";
import { addonPages } from "../host/pages";

/** Os ids da lista fixa de antes: o host antigo só guarda estes. */
export const isOverlayShortcut = (id: string): id is OverlayShortcut => Object.hasOwn(FALLBACK_SHORTCUTS, id);

/**
 * A tecla que vale para um atalho do manifesto. No host novo, a que ele guarda. No antigo, a da lista fixa se o id for
 * um dos de antes (o host novo usa a mesma, então a tecla escolhida não muda ao atualizar) e, senão, a padrão do
 * manifesto, que o host antigo não tem onde trocar.
 */
export function addonShortcutKey(
  shortcut: Pick<AddonShortcut, "id" | "default">,
  own: Pick<EveAddonShortcutsState, "supported" | "keys" | "defaults">,
  legacy: Readonly<Partial<Record<OverlayShortcut, string>>>,
): string {
  const chosen = own.supported ? own.keys[shortcut.id] : undefined;
  if (chosen) return chosen;
  if (isOverlayShortcut(shortcut.id) && legacy[shortcut.id]) return legacy[shortcut.id]!;
  return own.defaults[shortcut.id] ?? shortcut.default;
}

/** Dá para trocar a tecla: o host novo guarda qualquer atalho do manifesto; o antigo, só os da lista fixa. */
export const canAssignAddonShortcut = (id: string, supported: boolean) => supported || isOverlayShortcut(id);

/**
 * A tecla já é de outro atalho: um dos outros do addon ou um do overlay (esconder, editar…). Os da lista fixa com o
 * mesmo id de um atalho do addon são o mesmo atalho e não contam.
 */
export function shortcutTaken(id: string, accelerator: string, ownKeys: Readonly<Record<string, string>>, legacy: Readonly<Partial<Record<OverlayShortcut, string>>>): boolean {
  if (Object.entries(ownKeys).some(([other, key]) => other !== id && key === accelerator)) return true;
  return Object.entries(legacy).some(([other, key]) => other !== id && !Object.hasOwn(ownKeys, other) && key === accelerator);
}

/** O addon desta página; nulo fora de um host. */
function currentAddon(): string | null {
  try {
    return addonPages().addon;
  } catch {
    return null;
  }
}

/** Os atalhos do manifesto deste addon, com o id, o nome e a tecla padrão. Vazio fora do build. */
export function useDeclaredShortcuts(): readonly AddonShortcut[] {
  const addon = currentAddon();
  return (addon ? declaredShortcuts(addon) : null) ?? [];
}

/** A tecla que vale agora para o atalho `id` do manifesto deste addon (vazio se o manifesto não o declara). */
export function useAddonShortcutKey(id: string): string {
  const shortcut = useDeclaredShortcuts().find((item) => item.id === id);
  const own = useAddonShortcuts((state) => state);
  const legacy = useOverlayShortcuts();
  return shortcut ? addonShortcutKey(shortcut, own, legacy) : "";
}
