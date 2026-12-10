/**
 * Os atalhos padrão do EVE com Ctrl/Alt/Shift combinados, no formato da página. O atalho padrão de um addon não pode
 * ser um destes: o jogo também reage (Ctrl+Alt+W fechava todas as janelas do EVE ao abrir o mapa de wormholes).
 * Fonte: wiki.eveuniversity.org/Keyboard_controls (padrões do cliente; a pessoa pode ter mudado os dela no jogo).
 */
export const EVE_GAME_SHORTCUTS: Readonly<Record<string, string>> = {
  "Ctrl+Alt+KeyW": "Close All Windows",
  "Ctrl+Alt+Enter": "Reset Monitor",
  "Ctrl+Alt+Space": "Set Full Speed",
  "Ctrl+Shift+Tab": "Browse Window Menu Upwards",
  "Ctrl+Shift+PageDown": "Next Stacked Window",
  "Ctrl+Shift+PageUp": "Previous Stacked Window",
  "Ctrl+Shift+F9": "Toggle 3D View",
  "Ctrl+Shift+KeyA": "Zoom In",
  "Ctrl+Shift+KeyZ": "Zoom Out",
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].flatMap((slot) => [
    [`Ctrl+Shift+F${slot}`, `Overload Low Slot ${slot}`],
    [`Alt+Shift+F${slot}`, `Overload Medium Slot ${slot}`],
  ])),
  "Alt+Shift+KeyQ": "Quit Game",
  "Alt+Shift+KeyZ": "Toggle No Brackets",
  "Alt+Shift+KeyX": "Toggle Special Brackets",
  "Alt+Shift+KeyR": "Drones: Return and Orbit",
  "Ctrl+Alt+Shift+KeyM": "Open Monitor",
  "Ctrl+Alt+Shift+F12": "Toggle Audio",
  "Ctrl+Alt+Shift+KeyE": "Toggle Effects",
  "Ctrl+Alt+Shift+KeyT": "Toggle Turret Effects",
};

/** A mesma combinação, com os modificadores em qualquer ordem. */
function normalize(accelerator: string): string {
  const parts = accelerator.split("+");
  const key = parts.pop() ?? "";
  return [...parts.sort(), key].join("+");
}

const TAKEN = new Map(Object.entries(EVE_GAME_SHORTCUTS).map(([key, action]) => [normalize(key), action]));

/** A ação do jogo que já usa esse atalho por padrão, ou nula. */
export function eveGameShortcut(accelerator: string): string | null {
  return TAKEN.get(normalize(accelerator)) ?? null;
}
