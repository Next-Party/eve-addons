/*
  O host de desenvolvimento: só em `npm run dev` (shared/host/connect.ts), para cada página abrir sozinha na revisão.
  Nada daqui entra no build. Os dados são de exemplo, com pilotos e organizações inventados; as imagens são as
  públicas do EVE. As páginas do mesmo addon se falam pelo BroadcastChannel do navegador, no lugar do host.
*/
import { createElement } from "react";
import { create } from "zustand";
import type { EveAddonShortcutsState, EveHost, EveLocale, EveOverlayShortcutsStore, EveVoiceState, EveVoiceStore, OverlayShortcut } from "./host";
import { ApiError } from "./host/api";
import type { PageIdentity } from "./host/connect";
import { acceleratorKeys, FALLBACK_SHORTCUTS, formatAccelerator, recorderStep, toElectron } from "./host/keys";
import { type AddonPages, isFor, type PageTarget } from "./host/pages";

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const gate = (system: string, security: number, to: string, kills: number, minutes: number, camped: boolean) => ({ system, security, to, kills, lastKillAt: ago(minutes), camped });
const hop = (system: string, security: number, gates: object[] = []) => ({ system, security, kills: gates.length, gates });
const link = (id: string, from: string, to: string, signature: string, type: string, mass: number, hours: number) => ({ id, from, to, signature, type, mass, expiresAt: ago(-60 * hours) });
const fit = (id: string, ship: string, name: string, folder: string) => ({ id, ship, name, folder, eft: `[${ship}, ${name}]`, author: "", canDelete: true, createdAt: ago(1) });

/** Um piloto como o zKillboard responde (`lib/eve-zkillboard`). */
const zkill = (shipsDestroyed: number, shipsLost: number, recent: number, groups: number[]) => ({
  shipsDestroyed,
  shipsLost,
  soloKills: shipsDestroyed / 3,
  avgGangSize: 3,
  dangerRatio: 80,
  months: [{ year: new Date().getUTCFullYear(), month: new Date().getUTCMonth() + 1, shipsDestroyed: recent }],
  topShips: groups.map((groupID) => ({ groupID, shipTypeID: 17709, kills: 567, losses: 8 })),
  topLists: [{ type: "solarSystem", values: [{ solarSystemName: "Uedama" }, { solarSystemName: "Sivala" }] }],
  activity: { "0": { "22": 20 } },
});

const PILOTS = [
  { id: 1, name: "Vex Orlan", corporation: "Lanterna Rubra", alliance: "Frota do Vazio" },
  { id: 2, name: "Mira Dastan", corporation: "Lanterna Rubra", alliance: "Frota do Vazio" },
  { id: 3, name: "Tobin Kael", corporation: "Mineradora Aurora", alliance: null },
];

const NETWORK = { id: "11111111-1111-1111-1111-111111111111", name: "Frota do Vazio", public: false, approval: true, role: "owner", pending: false, active: true, members: 14, requests: 2 };

/** O que a API responderia a uma leitura, pelo caminho. A primeira que casa vale. */
const ANSWERS: [RegExp, () => unknown][] = [
  [/eve\/networks\/search/, () => [{ id: "22222222-2222-2222-2222-222222222222", name: "Intel de Delve", approval: true, members: 87, joined: false }]],
  [
    /eve\/networks\/[0-9a-f-]{36}/,
    () => ({
      network: NETWORK,
      inviteCode: "abcd23efgh",
      members: [
        { userId: "a", name: "Tobin Kael", role: "member", pending: true },
        { userId: "b", name: "Lia Noren", role: "member", pending: true },
        { userId: "c", name: "Vex Orlan", role: "owner", pending: false },
        { userId: "d", name: "Mira Dastan", role: "moderator", pending: false },
      ],
    }),
  ],
  [/eve\/networks/, () => [NETWORK, { ...NETWORK, id: "33333333-3333-3333-3333-333333333333", name: "Corp Aurora", public: true, approval: false, role: "member", members: 6, requests: 0, active: false }]],
  [
    /eve\/route/,
    () => ({
      live: true,
      hops: [
        hop("Jita", 0.9),
        hop("Perimeter", 0.9),
        hop("Uedama", 0.5, [gate("Uedama", 0.5, "Sivala", 7, 3, true)]),
        hop("Sivala", 0.6),
        { ...hop("Thera", -1), wormhole: { signature: "AYZ-900", type: "Q063", maxShip: "medium", expiresAt: ago(-300) } },
        { ...hop("Hatakani", 0.9), wormhole: { signature: "PXU-065", type: "E587", maxShip: "xlarge", expiresAt: ago(-120) } },
      ],
      avoided: [gate("Niarja", 0.5, "Madirmilire", 4, 6, true)],
      wormholesDown: false,
    }),
  ],
  [/gate-camps/, () => ({ live: true, gates: [gate("Uedama", 0.5, "Sivala", 7, 3, true), gate("Tama", 0.3, "Nourvukaiken", 4, 8, true)] })],
  [/eve\/nearby/, () => [{ system: "Perimeter", jumps: 0 }, { system: "Jita", jumps: 1 }, { system: "Urlen", jumps: 1 }, { system: "Sirppala", jumps: 2 }, { system: "Uedama", jumps: 4 }]],
  [/eve\/local/, () => PILOTS],
  [/eve\/marks/, () => []],
  [/eve\/standings/, () => [{ name: "Frota do Vazio", standing: -10 }]],
  [
    /eve\/scout/,
    () => [
      { id: "1", hub: "Thera", hubSignature: "PXU-065", type: "E587", system: "L6BY-P", signature: "AYZ-900", class: "ns", region: "Impass", maxShip: "xlarge", expiresAt: ago(-300) },
      { id: "2", hub: "Turnur", hubSignature: "XQS-745", type: "J377", system: "J132052", signature: "OEB-472", class: "c2", region: "B-R00005", maxShip: "medium", expiresAt: ago(-500) },
    ],
  ],
  [/eve\/map/, () => [link("1", "J123456", "J104523", "ABC-123", "H296", 0, 20), link("2", "J104523", "Thera", "KLM-452", "Q063", 1, 9), link("3", "J123456", "Hek", "XYZ-870", "B274", 2, 4)]],
  [
    /eve\/market\/\d+\/places/,
    () => [
      { place: "Jita IV - Moon 4 - Caldari Navy Assembly Plant", system: "Jita", security: 0.9, price: 5.41, volume: 84_200_000 },
      { place: null, system: "Perimeter", security: 0.9, price: 5.38, volume: 12_000_000 },
    ],
  ],
  [
    /eve\/market/,
    () => ({
      hubs: (
        [
          ["Jita", 5.41, 5.2],
          ["Amarr", 5.62, 5.11],
          ["Dodixie", 5.87, 4.9],
          ["Rens", 6.1, 4.75],
          ["Hek", 6.24, 4.6],
        ] as const
      ).map(([hub, sell, buy]) => ({ hub, sell, sellVolume: 84_200_000, buy, buyVolume: 61_500_000 })),
      history: Array.from({ length: 30 }, (_, day) => ({ date: ago(1440 * (30 - day)), average: 5 + Math.sin(day / 4) * 0.6 + day / 40, volume: 1 })),
    }),
  ],
  [/eve\/fits/, () => [fit("1", "Rifter", "PvP", "PvP"), fit("2", "Venture", "Solo", ""), fit("3", "Astero", "Scan", "PvP")]],
];

const ZKILL: [RegExp, unknown][] = [
  [/zkillboard.*\/1\//, zkill(1840, 96, 120, [833])],
  [/zkillboard.*\/2\//, zkill(412, 88, 40, [963])],
  [/zkillboard.*\/3\//, zkill(3, 17, 0, [])],
];

const wait = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 150));

function answer<T>(path: string): Promise<T> {
  const found = ANSWERS.find(([pattern]) => pattern.test(path));
  return found ? wait(found[1]() as T) : Promise.reject(new ApiError(404, "not_found", `Sem exemplo para ${path}`));
}

const LOCALES: readonly EveLocale[] = ["pt-BR", "en", "es"];
const LOCALE: EveLocale = LOCALES.find((locale) => locale === new URLSearchParams(window.location.search).get("lang")) ?? "pt-BR";

const DEFAULT_SHORTCUTS = FALLBACK_SHORTCUTS;

const useShortcuts = create<Record<OverlayShortcut, string> & { assign: (id: OverlayShortcut, accelerator: string) => void }>((set) => ({
  ...DEFAULT_SHORTCUTS,
  assign: (id, accelerator) => set({ [id]: accelerator } as Partial<Record<OverlayShortcut, string>>),
}));

/**
 * Os atalhos do manifesto, como o host novo guarda: começam vazios (vale o padrão do manifesto, que a página conhece
 * pelo build) e a troca fica só nesta aba.
 */
const useOwnShortcuts = create<EveAddonShortcutsState>((set, get) => ({
  supported: true,
  keys: {},
  defaults: {},
  assign: (id, accelerator) => set({ keys: { ...get().keys, [id]: accelerator } }),
}));

const useVoice = create<EveVoiceState>(() => ({
  target: { channelId: "demo", communityId: null },
  session: { room: { participants: [{ identity: "c", name: "Vex Orlan" }], speakingUserIds: new Set<string>() } },
}));

// Respostas estáveis: um objeto novo a cada desenho faria o React redesenhar sem fim.
const COMMUNITIES = { data: [{ id: "demo-community", name: "Comunidade de exemplo" }] };
const CHANNEL = { data: { name: "Fleet" } };
const PROVIDERS = { data: [{ provider: "eve", available: true }] };
const PREFERENCES = { data: { modules: ["eve-gates", "eve-intel", "eve-local", "eve-clients", "eve-wormholes", "eve-market", "eve-fits"] } };

/** O app de Windows de mentira: logs de chat com uma linha de intel de vez em quando, atalhos que nunca disparam. */
function fakeLogs() {
  let reads = 0;
  return {
    read: (channels: string[], game?: boolean) => {
      reads += 1;
      const lines = channels.length > 0 && reads % 8 === 0 ? [{ channel: channels[0]!, time: new Date().toISOString(), speaker: "Mira Dastan", text: "Urlen Loki +2" }] : [];
      return Promise.resolve({ found: true, channels: ["Intel 1", "Intel 2", "Corp"], system: "Perimeter", lines, game: game ? [] : undefined });
    },
  };
}

const listen = () => () => undefined;

export function createDevHost(): EveHost {
  // O zKillboard é lido direto pelo PC da pessoa, fora do host: em desenvolvimento, as respostas de exemplo.
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const found = ZKILL.find(([pattern]) => pattern.test(url));
    return found ? Promise.resolve(Response.json(found[1])) : original(input, init);
  };

  const logs = fakeLogs();
  return {
    api: {
      get: (path) => answer(path),
      post: (path) => (/eve\/local/.test(path) ? answer(path) : wait(undefined as never)),
      put: () => wait(undefined as never),
      patch: () => wait(undefined as never),
      delete: () => wait(undefined as never),
    },
    realtime: { on: () => () => undefined, addonSend: () => false },
    desktop: {
      insideApp: () => true,
      appVersion: () => "99.0.0",
      eveLogs: () => logs,
      eveLogFolder: () => () => Promise.resolve("Documentos/EVE/logs/Chatlogs"),
      eveMarket: () => ({ listen }),
      eveAlert: () => ({ listen }),
      addonShortcut: () => ({ listen }),
      eveScan: () => ({ listen }),
      eveClients: () => ({ open: () => undefined, close: () => undefined }),
      eveClientsList: async () => [
        { name: "Piloto Exemplo", front: true },
        { name: "Alt Exemplo", front: false },
      ],
      hasAddonOverlay: () => true,
    },
    notify: { playNotificationSound: () => undefined, desktopPermission: () => "denied", requestDesktopPermission: () => Promise.resolve("denied") },
    account: {
      useCommunities: () => COMMUNITIES,
      useChannel: () => CHANNEL,
      useConnectionProviders: () => PROVIDERS,
      useGamingPreferences: () => PREFERENCES,
      useCurrentUserId: () => "c",
      connectInWindow: () => Promise.resolve(null),
      startEveStandings: () => Promise.reject(new ApiError(503, "dev", "Sem login do EVE no modo de desenvolvimento.")),
      connectsOnlyInBrowser: () => false,
    },
    hotkeys: {
      acceleratorKeys,
      formatAccelerator,
      recorderStep,
      useVoiceHotkeysStore: (selector) => selector({ setRecording: () => undefined }),
      defaultOverlayShortcuts: DEFAULT_SHORTCUTS,
      toElectron,
      useOverlayShortcuts: useShortcuts as unknown as EveOverlayShortcutsStore,
      useAddonShortcuts: useOwnShortcuts,
    },
    useVoiceConnectionStore: useVoice as unknown as EveVoiceStore,
    useLocale: () => LOCALE,
    locale: () => LOCALE,
    usePageHidden: () => false,
    Link: ({ href, className, children }) => createElement("a", { href, className }, children),
  };
}

const DEV_OPTIONS: Readonly<Record<string, never>> = Object.freeze({});

/**
 * As páginas do mesmo addon, abertas em abas do navegador, se falam por um BroadcastChannel. As partilhas entre
 * addons vão por outro, sem conferir o manifesto: quem confere é o host de verdade.
 */
export function createDevPages(page: PageIdentity): AddonPages {
  const channel = new BroadcastChannel(`eve-addons-dev:${page.addon}`);
  const shared = new BroadcastChannel("eve-addons-dev:shared");
  const self = { role: page.role, panel: page.panel ?? null };
  return {
    addon: page.addon,
    ...self,
    // No desenvolvimento, a prévia é o `?preview=1` do endereço (`isPreview`).
    preview: false,
    // No desenvolvimento, vale o padrão de cada opção (o que o painel usa quando não chega nada).
    options: () => DEV_OPTIONS,
    onOptions: () => () => undefined,
    send: (to: PageTarget, data: unknown) => channel.postMessage({ to, data }),
    on: (handler) => {
      const receive = (event: MessageEvent<{ to: PageTarget; data: unknown }>) => {
        if (event.data && isFor(event.data.to, self)) handler(event.data.data);
      };
      channel.addEventListener("message", receive);
      return () => channel.removeEventListener("message", receive);
    },
    share: (key, value) => shared.postMessage({ key, value }),
    onShared: (key, handler) => {
      const receive = (event: MessageEvent<{ key: string; value: unknown }>) => {
        if (event.data?.key === key) handler(event.data.value);
      };
      shared.addEventListener("message", receive);
      return () => shared.removeEventListener("message", receive);
    },
  };
}
