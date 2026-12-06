import { eveHost } from "./index";

export type {
  DesktopAddonOverlay,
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
export const desktopEveScan = () => eveHost().desktop.eveScan();
export const desktopEveClients = () => eveHost().desktop.eveClients();
export const hasAddonOverlay = () => eveHost().desktop.hasAddonOverlay();
