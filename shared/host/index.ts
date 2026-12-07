import type { ComponentType, ReactNode } from "react";

/**
 * O que o addon do EVE pede a quem o hospeda (ADR 0082). O pacote não importa nada do NextParty: tudo
 * o que é dele (API, tempo real, app de Windows, voz, conta, atalhos, idioma) chega por aqui. Quem
 * hospeda registra uma vez, antes de qualquer tela do EVE abrir (`setEveHost`); o pacote só lê dentro
 * de funções, nunca ao carregar o módulo.
 */

export type EveLocale = "pt-BR" | "en" | "es";

export type EveDesktopPermission = NotificationPermission | "unsupported";

/** Uma linha de um canal de chat do EVE, como o jogo gravou. */
export interface DesktopEveLine {
  channel: string;
  time: string;
  speaker: string;
  text: string;
}

export type DesktopEveGameAlert = "attacked" | "depleted";

export interface DesktopEveChat {
  /** A pasta de logs do EVE existe neste PC. */
  found: boolean;
  /** Os canais com log recente, para a pessoa escolher os de intel. */
  channels: string[];
  /** O sistema em que o personagem está; nulo sem o Local gravado. */
  system: string | null;
  /** As linhas novas dos canais pedidos, desde a leitura anterior. */
  lines: DesktopEveLine[];
  /** O que aconteceu com a nave, se foi pedido. App 1.0.13. */
  game?: DesktopEveGameAlert[];
}

/** Os logs de chat do EVE; leitura que falha devolve nulo. */
export interface DesktopEveLogs {
  read(channels: string[], game?: boolean): Promise<DesktopEveChat | null>;
}

export interface DesktopEveScan {
  /** O texto copiado a cada aperto do atalho e, com `auto`, ao copiar com o EVE na frente. O segundo atalho (app 1.0.12) chama `onReport`. Devolve a função que desliga. */
  listen(accelerators: string[], auto: boolean, onText: (text: string, auto: boolean) => void, onReport?: () => void): () => void;
}

export interface DesktopEveMarket {
  /** A cada aperto do atalho do mercado; devolve a função que desliga. */
  listen(accelerators: string[], onPress: () => void): () => void;
}

/**
 * Um atalho de um addon pelo nome (`route`…): o app registra no Windows e avisa a cada aperto. Serve para qualquer
 * addon sem função própria no host; o pedido é o mesmo `shortcuts.listen` do mercado, com outro `kind`.
 */
export interface DesktopAddonShortcut {
  /**
   * A cada aperto; devolve a função que desliga. `onSupported` diz se o app registrou mesmo o atalho: um app antigo, sem
   * o canal por nome, responde que não (e o addon mostra o que o atalho abriria de outro jeito).
   */
  listen(accelerators: string[], onPress: () => void, onSupported?: (supported: boolean) => void): () => void;
}

export interface DesktopEveAlert {
  /** A cada aperto: 0 pede ajuda, 1 avisa de algo suspeito. Devolve a função que desliga. App 1.0.13. */
  listen(accelerators: string[], onPress: (index: number) => void): () => void;
}

/** Abre e fecha uma janela do app sobre o jogo. */
export interface DesktopAddonOverlay {
  open(accelerators?: string[], interactive?: boolean, onlyEve?: boolean): void;
  close(): void;
}

/** O app de Windows; cada parte é nula fora dele ou num app que ainda não a tem. */
export interface EveHostDesktop {
  /** A página está dentro do app (de qualquer versão). */
  insideApp(): boolean;
  /** A versão do app, pela ponte; nula fora dele. */
  appVersion(): string | null;
  eveLogs(): DesktopEveLogs | null;
  eveLogFolder(): ((choose?: boolean) => Promise<string>) | null;
  eveMarket(): DesktopEveMarket | null;
  eveAlert(): DesktopEveAlert | null;
  /** O atalho `kind` do addon; nulo fora do app. Opcional: o host que ainda não tem não ouve nada. */
  addonShortcut?(kind: string): DesktopAddonShortcut | null;
  eveScan(): DesktopEveScan | null;
  eveClients(): DesktopAddonOverlay | null;
  /** As janelas do EVE abertas agora (o personagem do título e se é a da frente); vazio fora do app. */
  eveClientsList?(): Promise<{ name: string; front: boolean }[] | null>;
  /** A janela dos addons sobre o jogo existe neste app. */
  hasAddonOverlay(): boolean;
  /** Só de painel: pega o mouse e o teclado sobre o jogo (on) ou devolve ao jogo. Sem host que atenda, não faz nada. */
  overlayInteract?(on: boolean): void;
}

export type EveRealtimeEventName = "eve.alert" | "eve.marks.updated" | "eve.networks.updated" | "addon.message";

export interface EveHostRealtime {
  /** Assina um evento do tempo real; devolve a função que cancela. */
  on(event: EveRealtimeEventName, handler: (payload: unknown) => void): () => void;
  /** Repassa aos outros da sala de voz o que o addon mandou. `false` sem conexão. */
  addonSend(channelId: string, applicationId: string, payload: string): boolean;
}

/** O pedaço da voz que o addon lê. */
export interface EveVoiceState {
  target: { channelId: string; communityId: string | null } | null;
  session: {
    room: {
      participants: readonly { identity: string; name?: string | null }[];
      speakingUserIds: ReadonlySet<string>;
    };
  } | null;
}

/** O store da voz (zustand) de quem hospeda, só para leitura. */
export interface EveVoiceStore {
  <Selected>(selector: (state: EveVoiceState) => Selected): Selected;
  getState(): EveVoiceState;
}

/** Uma consulta de quem hospeda: o addon só lê `data`. */
export interface EveHostQuery<T> {
  data: T | undefined;
}

export interface EveHostCommunity {
  id: string;
  name: string;
}

export interface EveHostConnectionProvider {
  provider: string;
  available: boolean;
}

export interface EveRecorderState {
  pendingModifier: string | null;
}

export type EveRecorderInput =
  | { type: "keydown" | "keyup"; code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; repeat?: boolean };

export type EveRecorderOutcome =
  | { type: "cancel" }
  | { type: "clear" }
  | { type: "commit"; accelerator: string }
  | { type: "pending"; label: string }
  | { type: "reserved"; reason: string }
  | { type: "ignore" };

export interface EveRecorderResult {
  state: EveRecorderState;
  outcome: EveRecorderOutcome;
  preventDefault: boolean;
}

/** Os atalhos das janelas sobre o jogo, neste PC (os de editar e esconder valem para todos os addons). */
export type OverlayShortcut = "edit" | "hide" | "clients" | "scan" | "report" | "market" | "help" | "suspect" | "route";

export type EveOverlayShortcutsState = Record<OverlayShortcut, string> & { assign: (id: OverlayShortcut, accelerator: string) => void };

export interface EveOverlayShortcutsStore {
  (): EveOverlayShortcutsState;
  <Selected>(selector: (state: EveOverlayShortcutsState) => Selected): Selected;
  getState(): EveOverlayShortcutsState;
}

/**
 * Os atalhos que o próprio addon declara no manifesto (`shortcuts`), pelo id. O host novo responde com eles no
 * `shortcuts.get` (`own` e `ownDefaults`) e guarda a troca pelo `shortcuts.set` com `{ own: id }`.
 */
export interface EveAddonShortcutsState {
  /** O host guarda esses atalhos. Falso no host antigo: vale a lista fixa (`OverlayShortcut`) ou o padrão do manifesto. */
  supported: boolean;
  /** A tecla de cada atalho declarado, como o host tem agora. */
  keys: Readonly<Record<string, string>>;
  /** A tecla padrão de cada um, a do manifesto. */
  defaults: Readonly<Record<string, string>>;
  assign: (id: string, accelerator: string) => void;
}

export interface EveAddonShortcutsStore {
  <Selected>(selector: (state: EveAddonShortcutsState) => Selected): Selected;
  getState(): EveAddonShortcutsState;
}

export interface EveVoiceHotkeysStore {
  <Selected>(selector: (state: { setRecording: (recording: boolean) => void }) => Selected): Selected;
}

export interface EveHostHotkeys {
  acceleratorKeys(accelerator: string): string[];
  formatAccelerator(accelerator: string): string;
  recorderStep(state: EveRecorderState, input: EveRecorderInput): EveRecorderResult;
  useVoiceHotkeysStore: EveVoiceHotkeysStore;
  defaultOverlayShortcuts: Record<OverlayShortcut, string>;
  /** O atalho no formato que o app registra no Windows; vazio se não servir. */
  toElectron(accelerator: string): string;
  useOverlayShortcuts: EveOverlayShortcutsStore;
  /** Os atalhos do manifesto deste addon. Opcional: o host que ainda não tem fica com a lista fixa. */
  useAddonShortcuts?: EveAddonShortcutsStore;
}

export interface EveHostAccount {
  useCommunities(): EveHostQuery<readonly EveHostCommunity[]>;
  useChannel(channelId: string | undefined): EveHostQuery<{ name: string }>;
  useConnectionProviders(): EveHostQuery<readonly EveHostConnectionProvider[]>;
  /** Os addons de jogo que a pessoa ligou (`eve-intel`, `eve-local`…). */
  useGamingPreferences(enabled?: boolean): EveHostQuery<{ modules?: readonly string[] }>;
  useCurrentUserId(): string | undefined;
  /** Abre `start` numa janela e espera ela voltar; nulo se o navegador bloqueou a janela. */
  connectInWindow(start: () => Promise<{ authorizationUrl: string }>): Promise<URLSearchParams | null>;
  /** Pede a autorização dos standings do EVE. */
  startEveStandings(): Promise<{ authorizationUrl: string }>;
  /** O login desse provedor só abre no navegador (app antigo). */
  connectsOnlyInBrowser(provider: string): boolean;
}

export interface EveHostNotify {
  playNotificationSound(): void;
  desktopPermission(): EveDesktopPermission;
  requestDesktopPermission(): Promise<EveDesktopPermission>;
}

export interface EveHostApi {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

export interface EveHost {
  /** Erro do servidor tem de sair como o `ApiError` do pacote (`host/api.ts`). */
  api: EveHostApi;
  realtime: EveHostRealtime;
  desktop: EveHostDesktop;
  notify: EveHostNotify;
  account: EveHostAccount;
  hotkeys: EveHostHotkeys;
  useVoiceConnectionStore: EveVoiceStore;
  /** O idioma em uso: o hook redesenha quando ele muda; a função serve fora do React. */
  useLocale(): EveLocale;
  locale(): EveLocale;
  /** A página está fora da vista (aba escondida, app minimizado): os relógios param. */
  usePageHidden(): boolean;
  /** O link de navegação de quem hospeda, sem recarregar a página. */
  Link: ComponentType<{ href: string; className?: string; children?: ReactNode }>;
}

let current: EveHost | null = null;

/** Registrado uma vez por quem hospeda, antes de a primeira tela do EVE abrir. */
export function setEveHost(host: EveHost): void {
  current = host;
}

export function eveHost(): EveHost {
  if (!current) throw new Error("Addon do EVE sem host: chame setEveHost antes de abrir uma tela do EVE.");
  return current;
}
