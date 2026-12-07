import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { connectRemote } from "./remote";

type Message = { overlay: 1; type: string; id?: string; name?: string; data?: unknown; to?: string };

/**
 * Um host de mentira pela ponte de app (`window.overlayBridge`): responde ao `ready` com o `init` e a cada pedido com
 * o que `answers` disser. Guarda o que a página mandou.
 */
function fakeBridge(answers: Record<string, (data: unknown) => unknown>) {
  const sent: Message[] = [];
  const listeners = new Set<(message: unknown) => void>();
  const deliver = (message: object) => {
    for (const listener of [...listeners]) listener({ overlay: 1, ...message });
  };
  const bridge = {
    send(message: Message) {
      sent.push(message);
      if (message.type === "ready") {
        queueMicrotask(() =>
          deliver({ type: "init", addon: "eve-local", panel: "background", role: "background", theme: {}, state: { editing: false, visible: true, scale: 100, opacity: 100, preview: false } }),
        );
      }
      if (message.type === "request") {
        const answer = answers[message.name!];
        queueMicrotask(() =>
          answer ? deliver({ type: "reply", id: message.id, ok: true, data: answer(message.data) }) : deliver({ type: "reply", id: message.id, ok: false, error: "recusado" }),
        );
      }
    },
    listen(listener: (message: unknown) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  (window as unknown as { overlayBridge?: unknown }).overlayBridge = bridge;
  return { sent, deliver, requests: () => sent.filter((message) => message.type === "request") };
}

afterEach(() => {
  delete (window as unknown as { overlayBridge?: unknown }).overlayBridge;
});

const BASE = {
  app: () => ({ insideApp: true, version: "1.0.14", overlay: true }),
  user: () => ({ id: "u1", communities: [{ id: "c", name: "Corp" }], providers: [], modules: ["eve-local"] }),
  locale: () => "en",
  "voice.subscribe": () => ({ target: { channelId: "v", communityId: null }, session: { room: { participants: [{ identity: "a", name: "A" }], speakingUserIds: ["a"] } } }),
};

describe("connectRemote", () => {
  it("liga pelo kit e traz o app, a pessoa, o idioma e a voz do host", async () => {
    fakeBridge(BASE);
    const { host } = await connectRemote({ addon: "eve-local", role: "background" });
    expect(host.desktop.insideApp()).toBe(true);
    expect(host.desktop.appVersion()).toBe("1.0.14");
    expect(host.locale()).toBe("en");
    expect(host.account.useCommunities().data).toEqual([{ id: "c", name: "Corp" }]);
    await vi.waitFor(() => expect(host.useVoiceConnectionStore.getState().session?.room.speakingUserIds.has("a")).toBe(true));
  });

  it("a API vai pelo pedido api, e o erro volta como ApiError com status e código", async () => {
    const { requests } = fakeBridge({
      ...BASE,
      api: (data) => ((data as { path: string }).path.endsWith("/marks") ? { ok: false, status: 403, code: "forbidden", message: "Não" } : { ok: true, data: [1] }),
    });
    const { host } = await connectRemote({ addon: "eve-local", role: "background" });
    await expect(host.api.post("/api/v1/me/eve/local", { names: ["a"] })).resolves.toEqual([1]);
    expect(requests().find((message) => message.name === "api")?.data).toEqual({ method: "POST", path: "/api/v1/me/eve/local", body: { names: ["a"] } });
    const failure = await host.api.get("/api/v1/me/eve/marks").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 403, code: "forbidden" });
  });

  it("o texto copiado pelo atalho chega como aviso do host, e parar desliga no host", async () => {
    const { deliver, requests } = fakeBridge({ ...BASE, "clipboard.listen": () => true, "clipboard.stop": () => null });
    const { host } = await connectRemote({ addon: "eve-local", role: "background" });
    const onText = vi.fn();
    const stop = host.desktop.eveScan()!.listen(["Control+Alt+V"], false, onText);
    expect(requests().at(-1)).toMatchObject({ name: "clipboard.listen", data: { accelerators: ["Control+Alt+V"], auto: false } });
    deliver({ type: "data", data: { kind: "clipboard", text: "Vex", auto: false }, from: "host" });
    expect(onText).toHaveBeenCalledWith("Vex", false);
    // Dado de outra página do addon não é aviso do host.
    deliver({ type: "data", data: { kind: "clipboard", text: "x", auto: false }, from: "interface" });
    expect(onText).toHaveBeenCalledTimes(1);
    stop();
    expect(requests().at(-1)).toMatchObject({ name: "clipboard.stop" });
  });

  it("o atalho do addon diz se o app o registrou: o app antigo responde que não", async () => {
    fakeBridge({ ...BASE, "shortcuts.listen": () => false });
    const { host } = await connectRemote({ addon: "eve-fits", role: "background" });
    const onSupported = vi.fn();
    host.desktop.addonShortcut!("open")!.listen(["Control+Alt+F"], () => undefined, onSupported);
    await vi.waitFor(() => expect(onSupported).toHaveBeenCalledWith(false));
  });

  it("o atalho do addon pelo nome: liga com o kind, só o aperto dele chama, e parar desliga no host", async () => {
    const { deliver, requests } = fakeBridge({ ...BASE, "shortcuts.listen": () => true, "shortcuts.stop": () => null });
    const { host } = await connectRemote({ addon: "eve-gates", role: "background" });
    const onPress = vi.fn();
    const stop = host.desktop.addonShortcut!("route")!.listen(["Control+Alt+R"], onPress);
    expect(requests().at(-1)).toMatchObject({ name: "shortcuts.listen", data: { id: "route", kind: "route", accelerators: ["Control+Alt+R"] } });
    deliver({ type: "data", data: { kind: "shortcut", id: "route", index: 0 }, from: "host" });
    // O atalho de outro addon não chama este.
    deliver({ type: "data", data: { kind: "shortcut", id: "market", index: 0 }, from: "host" });
    expect(onPress).toHaveBeenCalledTimes(1);
    stop();
    expect(requests().at(-1)).toMatchObject({ name: "shortcuts.stop", data: { id: "route", kind: "route" } });
  });

  it("os atalhos do manifesto: o host novo manda `own`, e trocar grava pelo shortcuts.set com o id", async () => {
    const { requests } = fakeBridge({
      ...BASE,
      "shortcuts.get": () => ({ shortcuts: {}, defaults: {}, own: { clients: "Ctrl+Shift+PageDown", thumbnails: "Ctrl+Alt+KeyY" }, ownDefaults: { clients: "Ctrl+Shift+PageDown", thumbnails: "Ctrl+Alt+KeyT" } }),
      "shortcuts.set": () => null,
    });
    const { host } = await connectRemote({ addon: "eve-clients", role: "interface" });
    const own = host.hotkeys.useAddonShortcuts!;
    expect(own.getState()).toMatchObject({ supported: true, keys: { thumbnails: "Ctrl+Alt+KeyY" }, defaults: { thumbnails: "Ctrl+Alt+KeyT" } });
    own.getState().assign("thumbnails", "Ctrl+Alt+KeyU");
    expect(own.getState().keys.thumbnails).toBe("Ctrl+Alt+KeyU");
    expect(requests().at(-1)).toMatchObject({ name: "shortcuts.set", data: { own: "thumbnails", accelerator: "Ctrl+Alt+KeyU" } });
  });

  it("o host antigo não manda `own`: os atalhos do manifesto ficam sem lugar no host", async () => {
    fakeBridge({ ...BASE, "shortcuts.get": () => ({ shortcuts: { clients: "Ctrl+Shift+PageDown" }, defaults: {} }) });
    const { host } = await connectRemote({ addon: "eve-clients", role: "interface" });
    expect(host.hotkeys.useAddonShortcuts!.getState()).toMatchObject({ supported: false, keys: {} });
  });

  it("fora do app, nada do PC", async () => {
    fakeBridge({ ...BASE, app: () => ({ insideApp: false, version: null, overlay: false }) });
    const { host } = await connectRemote({ addon: "eve-local", role: "background" });
    expect(host.desktop.eveLogs()).toBeNull();
    expect(host.desktop.eveScan()).toBeNull();
    expect(host.desktop.addonShortcut?.("route")).toBeNull();
  });

  it("as páginas do addon e as partilhas entre addons passam pelo host", async () => {
    const { deliver, sent, requests } = fakeBridge({ ...BASE, "shared.listen": () => ({ value: { nearby: [], ahead: [] } }), "shared.publish": () => null });
    const { pages } = await connectRemote({ addon: "eve-local", role: "background" });
    pages.send("panels", { type: "local" });
    expect(sent.at(-1)).toEqual({ overlay: 1, type: "send", data: { type: "local" }, to: "panels" });
    const fromPanel = vi.fn();
    pages.on(fromPanel);
    deliver({ type: "data", data: { type: "hello" }, from: "threats" });
    expect(fromPanel).toHaveBeenCalledWith({ type: "hello" });

    const around = vi.fn();
    pages.onShared("eve.around", around);
    await vi.waitFor(() => expect(around).toHaveBeenCalledWith({ nearby: [], ahead: [] }));
    deliver({ type: "data", data: { nearby: [{ system: "Jita", jumps: 0 }], ahead: [] }, from: "shared:eve.around" });
    expect(around).toHaveBeenLastCalledWith({ nearby: [{ system: "Jita", jumps: 0 }], ahead: [] });
    expect(fromPanel).toHaveBeenCalledTimes(1);
    pages.share("eve.intel-systems", ["Jita"]);
    expect(requests().at(-1)).toMatchObject({ name: "shared.publish", data: { key: "eve.intel-systems", value: ["Jita"] } });
  });
});
