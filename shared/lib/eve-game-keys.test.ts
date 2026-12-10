import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { FALLBACK_SHORTCUTS } from "../host/keys";
import { eveGameShortcut } from "./eve-game-keys";

const ADDONS = join(__dirname, "..", "..", "addons");

it("reconhece o atalho do jogo com os modificadores em qualquer ordem", () => {
  expect(eveGameShortcut("Ctrl+Alt+KeyW")).toBe("Close All Windows");
  expect(eveGameShortcut("Alt+Ctrl+KeyW")).toBe("Close All Windows");
  expect(eveGameShortcut("Ctrl+Alt+KeyH")).toBeNull();
});

it("nenhum atalho padrão dos addons é um atalho padrão do EVE", () => {
  const defaults: [string, string][] = [];
  for (const addon of readdirSync(ADDONS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    let manifest: { shortcuts?: { id: string; default?: string }[] };
    try {
      manifest = JSON.parse(readFileSync(join(ADDONS, addon.name, "manifest.json"), "utf8"));
    } catch {
      continue;
    }
    for (const shortcut of manifest.shortcuts ?? []) if (shortcut.default) defaults.push([`${addon.name}/${shortcut.id}`, shortcut.default]);
  }
  // `hide` é o do app que hospeda (esconder o overlay); muda lá, numa versão nova do app.
  for (const [id, key] of Object.entries(FALLBACK_SHORTCUTS)) if (id !== "hide") defaults.push([`host/${id}`, key]);
  expect(defaults.length).toBeGreaterThan(5);
  expect(defaults.filter(([, key]) => eveGameShortcut(key))).toEqual([]);
});
