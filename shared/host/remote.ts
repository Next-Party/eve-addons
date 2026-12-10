import { createElement, useEffect, useState, useSyncExternalStore } from "react";
import { create } from "zustand";
import { connectPanel, type PanelConnection } from "../../vendor/overlay-kit/src/painel.ts";
import { ApiError } from "./api";
import type { PageIdentity } from "./connect";
import type {
  DesktopEveChat,
  EveAddonShortcutsState,
  EveHost,
  EveHostCommunity,
  EveHostConnectionProvider,
  EveLocale,
  EveOverlayShortcutsState,
  EveOverlayShortcutsStore,
  EveVoiceState,
  EveVoiceStore,
  OverlayShortcut,
} from "./index";
import { acceleratorKeys, FALLBACK_SHORTCUTS, formatAccelerator, recorderStep, toElectron } from "./keys";
import type { AddonPages } from "./pages";
import { mayRequest } from "./permissions";

/**
 * O host de verdade (ADR 0082): o programa que abriu a página, pelo protocolo do kit do Next-Party/overlay. Cada
 * função do `EveHost` vira um pedido com nome (a tabela de docs/protocolo.md do overlay), e quem hospeda confere a
 * permissão com o manifesto que instalou. O que ele avisa depois (o idioma, a voz, um atalho, o texto copiado, um
 * evento do servidor) chega como dado com `from: "host"`.
 */

/** Sem opções: o mesmo objeto sempre, para o React não redesenhar à toa. */
const NO_OPTIONS: Readonly<Record<string, never>> = Object.freeze({});

interface AppInfo {
  insideApp: boolean;
  version: string | null;
  overlay: boolean;
}

interface UserInfo {
  id: string | null;
  communities: EveHostCommunity[];
  providers: EveHostConnectionProvider[];
  modules: string[];
}

type HostEvent =
  | { kind: "locale"; locale: EveLocale }
  | { kind: "realtime"; event: string; payload: unknown }
  | { kind: "voice"; state: { target: EveVoiceState["target"]; session: { room: { participants: { identity: string; name: string | null }[]; speakingUserIds: string[] } } | null } }
  | { kind: "shortcut"; id: string; index: number }
  | { kind: "clipboard"; text: string; auto: boolean }
  | { kind: "clipboard.report" };

const LOCALES: readonly EveLocale[] = ["pt-BR", "en", "es"];
const INIT_TIMEOUT_MS = 10_000;

const isEvent = (data: unknown): data is HostEvent => typeof data === "object" && data !== null && typeof (data as { kind?: unknown }).kind === "string";

/** Espera o `init` de quem hospeda; sem ele no prazo, a página está fora de um host. */
function waitInit(panel: PanelConnection): Promise<void> {
  if (panel.info) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error("sem init"));
    }, INIT_TIMEOUT_MS);
    const stop = panel.onInit(() => {
      clearTimeout(timer);
      stop();
      resolve();
    });
  });
}

function voiceState(event: Extract<HostEvent, { kind: "voice" }>["state"]): EveVoiceState {
  return {
    target: event.target,
    session: event.session ? { room: { participants: event.session.room.participants, speakingUserIds: new Set(event.session.room.speakingUserIds) } } : null,
  };
}

/** Liga a página ao host pelo kit. Rejeita se não há host do outro lado. */
export async function connectRemote(page: PageIdentity, allowedOrigins?: string[]): Promise<{ host: EveHost; pages: AddonPages }> {
  const panel = connectPanel({ autoHeight: page.role === "panel", autoWidth: page.role === "panel" && page.autoWidth === true, ...(allowedOrigins ? { allowedOrigins } : {}) });
  if (panel.standalone) throw new Error("sem host");
  await waitInit(panel);
  const ask = <T>(name: string, data?: unknown) => panel.request(name, data) as Promise<T>;

  // Os avisos do host, por tipo; as mensagens das outras páginas do addon vão para `pages`.
  const listeners = new Set<(event: HostEvent) => void>();
  const pageListeners = new Set<(data: unknown) => void>();
  panel.onData((data, from) => {
    if (from === "host") {
      if (isEvent(data)) for (const listener of listeners) listener(data);
      return;
    }
    for (const listener of pageListeners) listener(data);
  });
  const onEvent = (listener: (event: HostEvent) => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const [app, user, locale, shortcuts] = await Promise.all([
    ask<AppInfo>("app").catch((): AppInfo => ({ insideApp: false, version: null, overlay: false })),
    ask<UserInfo>("user").catch((): UserInfo => ({ id: null, communities: [], providers: [], modules: [] })),
    ask<EveLocale>("locale").catch((): EveLocale => "pt-BR"),
    // Sem a permissão "shortcuts" o host recusaria (e anotaria no log): nem pede, e valem os padrões, só para mostrar.
    mayRequest(page.addon, "shortcuts")
      ? ask<{ shortcuts: Record<string, string>; defaults: Record<string, string>; own?: Record<string, string>; ownDefaults?: Record<string, string> }>("shortcuts.get").catch(() => null)
      : Promise.resolve(null),
  ]);

  const useLocaleStore = create<{ locale: EveLocale }>(() => ({ locale: LOCALES.includes(locale) ? locale : "pt-BR" }));
  onEvent((event) => {
    if (event.kind === "locale" && LOCALES.includes(event.locale)) useLocaleStore.setState({ locale: event.locale });
  });

  const useVoice = create<EveVoiceState>(() => ({ target: null, session: null }));
  onEvent((event) => {
    if (event.kind === "voice") useVoice.setState(voiceState(event.state));
  });
  void ask<Extract<HostEvent, { kind: "voice" }>["state"]>("voice.subscribe").then(
    (state) => useVoice.setState(voiceState(state)),
    () => undefined,
  );

  const defaults = { ...FALLBACK_SHORTCUTS, ...(shortcuts?.defaults as Partial<Record<OverlayShortcut, string>> | undefined) };
  const useShortcuts = create<EveOverlayShortcutsState>((set) => ({
    ...defaults,
    ...(shortcuts?.shortcuts as Partial<Record<OverlayShortcut, string>> | undefined),
    assign: (id, accelerator) => {
      set({ [id]: accelerator } as Partial<EveOverlayShortcutsState>);
      void ask("shortcuts.set", { id, accelerator }).catch(() => undefined);
    },
  }));

  // Os atalhos do manifesto deste addon: só o host novo responde `own`. Sem ele, a página fica com a lista fixa.
  const own = textRecord(shortcuts?.own);
  const useOwnShortcuts = create<EveAddonShortcutsState>((set, get) => ({
    supported: own !== null,
    keys: own ?? {},
    defaults: textRecord(shortcuts?.ownDefaults) ?? {},
    assign: (id, accelerator) => {
      set({ keys: { ...get().keys, [id]: accelerator } });
      void ask("shortcuts.set", { own: id, accelerator }).catch(() => undefined);
    },
  }));

  // Cada evento do tempo real é assinado no host uma vez, na primeira página que pede.
  const realtimeHandlers = new Map<string, Set<(payload: unknown) => void>>();
  onEvent((event) => {
    if (event.kind === "realtime") for (const handler of realtimeHandlers.get(event.event) ?? []) handler(event.payload);
  });

  const COMMUNITIES = { data: user.communities };
  const PROVIDERS = { data: user.providers };
  const PREFERENCES = { data: { modules: user.modules } };

  const inApp = app.insideApp;
  const host: EveHost = {
    api: {
      get: (path) => callApi("GET", path),
      post: (path, body) => callApi("POST", path, body),
      put: (path, body) => callApi("PUT", path, body),
      patch: (path, body) => callApi("PATCH", path, body),
      delete: (path) => callApi("DELETE", path),
    },
    realtime: {
      on(event, handler) {
        let set = realtimeHandlers.get(event);
        if (!set) {
          set = new Set();
          realtimeHandlers.set(event, set);
          void ask("realtime.subscribe", { event }).catch(() => undefined);
        }
        set.add(handler);
        return () => set.delete(handler);
      },
      addonSend(channelId, applicationId, payload) {
        void ask("realtime.addonSend", { channelId, applicationId, payload }).catch(() => undefined);
        return true;
      },
    },
    desktop: {
      insideApp: () => inApp,
      appVersion: () => app.version,
      eveLogs: () => (inApp ? { read: (channels: string[], game?: boolean) => ask<DesktopEveChat | null>("game.chatLogs.read", { channels, game: game === true }).catch(() => null) } : null),
      eveLogFolder: () => (inApp ? (choose?: boolean) => ask<string | null>("game.chatLogs.folder", { choose: choose === true }).then((folder) => folder ?? "") : null),
      eveMarket: () =>
        inApp
          ? {
              listen(accelerators, onPress) {
                void ask("shortcuts.listen", { kind: "market", accelerators }).catch(() => undefined);
                const stop = onEvent((event) => {
                  if (event.kind === "shortcut" && event.id === "market") onPress();
                });
                return () => {
                  stop();
                  void ask("shortcuts.stop", { kind: "market" }).catch(() => undefined);
                };
              },
            }
          : null,
      eveAlert: () =>
        inApp
          ? {
              listen(accelerators, onPress) {
                void ask("shortcuts.listen", { kind: "alert", accelerators }).catch(() => undefined);
                const stop = onEvent((event) => {
                  if (event.kind === "shortcut" && event.id === "alert") onPress(event.index);
                });
                return () => {
                  stop();
                  void ask("shortcuts.stop", { kind: "alert" }).catch(() => undefined);
                };
              },
            }
          : null,
      // Sem a permissão "shortcuts" o host recusaria: nem pede.
      addonShortcut: (kind) =>
        inApp && mayRequest(page.addon, "shortcuts")
          ? {
              listen(accelerators, onPress, onSupported) {
                // O atalho declarado no manifesto: a tecla é a que a pessoa escolheu no host (as `accelerators` ficam
                // para o host antigo, que só conhecia a tecla mandada).
                void ask<boolean>("shortcuts.listen", { id: kind, kind, accelerators }).then(
                  (supported) => onSupported?.(supported !== false),
                  () => onSupported?.(false),
                );
                const stop = onEvent((event) => {
                  if (event.kind === "shortcut" && event.id === kind) onPress();
                });
                return () => {
                  stop();
                  void ask("shortcuts.stop", { id: kind, kind }).catch(() => undefined);
                };
              },
            }
          : null,
      eveScan: () =>
        inApp
          ? {
              listen(accelerators, auto, onText, onReport) {
                void ask("clipboard.listen", { accelerators, auto }).catch(() => undefined);
                const stop = onEvent((event) => {
                  if (event.kind === "clipboard") onText(event.text, event.auto);
                  else if (event.kind === "clipboard.report") onReport?.();
                });
                return () => {
                  stop();
                  void ask("clipboard.stop").catch(() => undefined);
                };
              },
            }
          : null,
      eveClients: () =>
        inApp
          ? {
              open: (accelerators) => void ask("game.windows.open", { accelerators: accelerators ?? [] }).catch(() => undefined),
              close: () => void ask("game.windows.close").catch(() => undefined),
            }
          : null,
      eveClientsList: () => (inApp ? ask<{ name: string; front: boolean }[]>("game.windows.list").catch(() => null) : Promise.resolve(null)),
      hasAddonOverlay: () => app.overlay,
      overlayInteract: (on: boolean) => {
        if (page.role === "panel") void ask("overlay.interact", { on }).catch(() => undefined);
      },
    },
    notify: {
      playNotificationSound: () => void ask("notify.sound").catch(() => undefined),
      // A notificação do sistema é desta página (da origem do addon), não de quem hospeda.
      desktopPermission: () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission),
      requestDesktopPermission: async () => (typeof Notification === "undefined" ? "unsupported" : Notification.requestPermission()),
    },
    account: {
      useCommunities: () => COMMUNITIES,
      useChannel: (channelId) => {
        const [data, setData] = useState<{ name: string } | undefined>(undefined);
        useEffect(() => {
          if (!channelId) return;
          let alive = true;
          ask<{ name: string }>("user.channel", { channelId }).then(
            (channel) => alive && setData(channel),
            () => undefined,
          );
          return () => {
            alive = false;
          };
        }, [channelId]);
        return { data };
      },
      useConnectionProviders: () => PROVIDERS,
      useGamingPreferences: () => PREFERENCES,
      useCurrentUserId: () => user.id ?? undefined,
      // O host abre a janela da autorização (do lado dele, com a sessão dele) e devolve o que veio na volta. Só os
      // standings do EVE passam por aqui.
      connectInWindow: async () => {
        const back = await ask<{ params: [string, string][] } | null>("account.connectEveStandings");
        return back ? new URLSearchParams(back.params) : null;
      },
      startEveStandings: () => Promise.reject(new ApiError(503, "host_window", "A autorização abre pelo programa que abriu o addon.")),
      connectsOnlyInBrowser: () => false,
    },
    hotkeys: {
      acceleratorKeys,
      formatAccelerator,
      recorderStep,
      useVoiceHotkeysStore: (selector) => selector({ setRecording: (recording) => void ask("shortcuts.recording", { recording }).catch(() => undefined) }),
      defaultOverlayShortcuts: defaults,
      toElectron,
      useOverlayShortcuts: useShortcuts as unknown as EveOverlayShortcutsStore,
      useAddonShortcuts: useOwnShortcuts,
    },
    useVoiceConnectionStore: useVoice as unknown as EveVoiceStore,
    useLocale: () => useLocaleStore((state) => state.locale),
    locale: () => useLocaleStore.getState().locale,
    usePageHidden: () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "hidden"),
    // Os caminhos são do programa que hospeda, não desta página: abrem numa janela nova.
    Link: ({ href, className, children }) => createElement("a", { href, className, target: "_blank", rel: "noreferrer" }, children),
  };

  async function callApi<T>(method: string, path: string, body?: unknown): Promise<T> {
    const answer = await ask<{ ok: true; data: T } | { ok: false; status: number; code: string; message: string }>("api", body === undefined ? { method, path } : { method, path, body });
    if (answer.ok) return answer.data;
    throw new ApiError(answer.status, answer.code, answer.message);
  }

  const pages: AddonPages = {
    addon: page.addon,
    role: page.role,
    panel: page.panel ?? null,
    // O motor diz no `init` se esta é a cópia da prévia (não dá para mudar depois: a prévia é outro quadro).
    preview: panel.state?.preview === true,
    options: () => panel.state?.options ?? NO_OPTIONS,
    onOptions: (handler) => panel.onState(() => handler()),
    onClose: (handler) => panel.onClose(handler),
    send: (to, data) => panel.send(data, to),
    on(handler) {
      pageListeners.add(handler);
      return () => pageListeners.delete(handler);
    },
    share: (key, value) => panel.share(key, value),
    onShared: (key, handler) => panel.onShared(key, handler),
  };

  return { host, pages };
}

/** Um objeto `{ id: tecla }` do host, só com textos; nulo se o host não mandou (o antigo). */
function textRecord(value: unknown): Record<string, string> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
