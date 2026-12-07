import { eveHost } from "./index";

export type {
  DesktopAddonOverlay,
  DesktopAddonShortcut,
  DesktopEveAlert,
  DesktopEveChat,
  DesktopEveGameAlert,
  DesktopEveLine,
  DesktopEveLogs,
  DesktopEveMarket,
  DesktopEveScan,
} from "./index";

/** A página está dentro do app de Windows (de qualquer versão). O `scope` fica pela assinatura de antes. */
export const insideDesktopApp = (_scope?: object) => eveHost().desktop.insideApp();

/** A versão do app; nula fora dele. */
export const desktopAppVersion = () => eveHost().desktop.appVersion();

export const desktopEveLogs = () => eveHost().desktop.eveLogs();
export const desktopEveLogFolder = () => eveHost().desktop.eveLogFolder();
export const desktopEveMarket = () => eveHost().desktop.eveMarket();
export const desktopEveAlert = () => eveHost().desktop.eveAlert();
/** O atalho `kind` do addon (o da rota é `route`); nulo fora do app ou num host que ainda não atende. */
export const desktopAddonShortcut = (kind: string) => eveHost().desktop.addonShortcut?.(kind) ?? null;
export const desktopEveScan = () => eveHost().desktop.eveScan();
export const desktopEveClients = () => eveHost().desktop.eveClients();
/** As janelas do EVE abertas agora; nulo fora do app ou num host que ainda não atende (a tela não mostra a lista). */
export const desktopEveClientsList = () => eveHost().desktop.eveClientsList?.() ?? Promise.resolve(null);
/** Painel sobre o jogo: pega o mouse e o teclado (on) ou devolve ao jogo. */
export const desktopOverlayInteract = (on: boolean) => eveHost().desktop.overlayInteract?.(on);
export const hasAddonOverlay = () => eveHost().desktop.hasAddonOverlay();
