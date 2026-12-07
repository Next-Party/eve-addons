import { describe, expect, it } from "vitest";
import { addonShortcutKey, canAssignAddonShortcut, shortcutTaken } from "./addon-shortcuts";

const NEW_HOST = { supported: true, keys: { clients: "Ctrl+Shift+End", thumbnails: "Ctrl+Alt+KeyY" }, defaults: { clients: "Ctrl+Shift+PageDown", thumbnails: "Ctrl+Alt+KeyT" } };
const OLD_HOST = { supported: false, keys: {}, defaults: {} };
const LEGACY = { hide: "Ctrl+Shift+PageUp", clients: "Ctrl+Shift+Home" };

describe("addonShortcutKey", () => {
  it("no host novo, vale a tecla que ele guarda", () => {
    expect(addonShortcutKey({ id: "thumbnails", default: "Ctrl+Alt+KeyT" }, NEW_HOST, LEGACY)).toBe("Ctrl+Alt+KeyY");
    expect(addonShortcutKey({ id: "clients", default: "Ctrl+Shift+PageDown" }, NEW_HOST, LEGACY)).toBe("Ctrl+Shift+End");
  });

  it("no host antigo, um id da lista fixa usa a tecla de lá; um novo, a padrão do manifesto", () => {
    expect(addonShortcutKey({ id: "clients", default: "Ctrl+Shift+PageDown" }, OLD_HOST, LEGACY)).toBe("Ctrl+Shift+Home");
    expect(addonShortcutKey({ id: "thumbnails", default: "Ctrl+Alt+KeyT" }, OLD_HOST, LEGACY)).toBe("Ctrl+Alt+KeyT");
  });

  it("sem a tecla no host novo (o de desenvolvimento), cai na lista fixa e depois na padrão", () => {
    const empty = { supported: true, keys: {}, defaults: {} };
    expect(addonShortcutKey({ id: "clients", default: "Ctrl+Shift+PageDown" }, empty, LEGACY)).toBe("Ctrl+Shift+Home");
    expect(addonShortcutKey({ id: "thumbnails", default: "Ctrl+Alt+KeyT" }, empty, LEGACY)).toBe("Ctrl+Alt+KeyT");
  });
});

describe("canAssignAddonShortcut", () => {
  it("o host antigo só guarda os da lista fixa", () => {
    expect(canAssignAddonShortcut("thumbnails", true)).toBe(true);
    expect(canAssignAddonShortcut("clients", false)).toBe(true);
    expect(canAssignAddonShortcut("thumbnails", false)).toBe(false);
  });
});

describe("shortcutTaken", () => {
  const own = { clients: "Ctrl+Shift+PageDown", thumbnails: "Ctrl+Alt+KeyT" };
  const legacy = { hide: "Ctrl+Shift+PageUp", clients: "Ctrl+Shift+PageDown", market: "Ctrl+Alt+KeyM" };

  it("a tecla de outro atalho do addon ou do overlay está ocupada", () => {
    expect(shortcutTaken("thumbnails", "Ctrl+Shift+PageDown", own, legacy)).toBe(true);
    expect(shortcutTaken("thumbnails", "Ctrl+Shift+PageUp", own, legacy)).toBe(true);
    expect(shortcutTaken("thumbnails", "Ctrl+Alt+KeyM", own, legacy)).toBe(true);
  });

  it("a própria tecla e a do mesmo atalho na lista fixa não contam", () => {
    expect(shortcutTaken("thumbnails", "Ctrl+Alt+KeyT", own, legacy)).toBe(false);
    expect(shortcutTaken("clients", "Ctrl+Shift+PageDown", own, legacy)).toBe(false);
    expect(shortcutTaken("thumbnails", "Ctrl+Alt+KeyU", own, legacy)).toBe(false);
  });
});
