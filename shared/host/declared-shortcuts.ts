import type { AddonShortcut } from "../../vendor/overlay-kit/src/atalhos.ts";

declare const __ADDON_SHORTCUTS__: Record<string, AddonShortcut[]> | undefined;

/**
 * Os atalhos que o manifesto de cada addon declara (`shortcuts`), gravados no build (vite.config.ts), como as
 * permissões. A página não recebe o manifesto do host: sem isto, a interface não saberia o nome nem a tecla padrão
 * dos próprios atalhos. Fora do build (testes), nulo.
 */
export function declaredShortcuts(addon: string): readonly AddonShortcut[] | null {
  if (typeof __ADDON_SHORTCUTS__ === "undefined") return null;
  return __ADDON_SHORTCUTS__[addon] ?? [];
}
