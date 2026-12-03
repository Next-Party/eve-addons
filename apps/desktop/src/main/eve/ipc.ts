import { app, clipboard, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent, type WebContents } from "electron";
import { join } from "node:path";
import { IPC } from "../../shared/bridge";
import { createOverlayShortcuts } from "../overlay-shortcuts";
import { createEveChatLogs, findChatLogs } from "./chat-logs";
import { setupEveSwitcher } from "./client-switcher";
import { loadEveWindows, type EveWindowApi } from "./client-windows";
import { watchCopied } from "./copied";

/** Um Local lotado tem uns 2.000 nomes. */
const MAX_COPIED = 80_000;
const COPIED_EVERY_MS = 700;

export interface EveDeps {
  appOrigin: string;
  isTrustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean;
  log: { warn(message: string): void };
  /** A pasta que a pessoa escolheu para os logs de chat. */
  logsPath: { get(): string | undefined; set(folder: string): void };
  chooseFolder(): Promise<string | null>;
}

/** Tudo o que os addons do EVE (ADR 0080) alcançam no PC: as janelas do jogo, a pasta de logs de chat e o texto copiado. */
export function setupEve({ appOrigin, isTrustedSender, log, logsPath, chooseFolder }: EveDeps): void {
  // As outras contas em miniatura: koffi carregado só quando a pessoa abre.
  let windows: EveWindowApi | null | undefined;
  const api = (): EveWindowApi | null => (windows === undefined ? (windows = loadEveWindows()) : windows);
  setupEveSwitcher({ appOrigin, api, isTrustedSender, log });

  // Os nomes copiados do Local: no atalho ou, se a pessoa quiser, ao copiar com o EVE na frente.
  let site: WebContents | null = null;
  const watch = watchCopied({
    read: async () => (await clipboard.readText()).slice(0, MAX_COPIED),
    playing: () => {
      const front = api()?.foreground();
      return front != null && api()!.list().some((client) => client.hwnd === front);
    },
    send: (text, auto) => {
      if (site && !site.isDestroyed()) site.send(IPC.eveScanText, text, auto);
    },
  });
  let timer: ReturnType<typeof setInterval> | undefined;
  const scan = createOverlayShortcuts([{ fallback: "Control+Alt+V", run: () => void watch.press().catch(() => undefined) }], log.warn);
  ipcMain.removeAllListeners(IPC.eveScanListen);
  ipcMain.on(IPC.eveScanListen, (event: IpcMainEvent, accelerators: unknown, auto: unknown) => {
    if (!isTrustedSender(event)) return;
    site = event.sender;
    clearInterval(timer);
    if (accelerators === null) {
      scan.clear();
      return;
    }
    scan.set(accelerators);
    if (auto === true) timer = setInterval(() => void watch.tick().catch(() => undefined), COPIED_EVERY_MS);
  });

  // O mercado sobre o jogo: o atalho só avisa o site.
  const market = createOverlayShortcuts([{ fallback: "Control+Alt+M", run: () => site && !site.isDestroyed() && site.send(IPC.eveMarketPress) }], log.warn);
  ipcMain.removeAllListeners(IPC.eveMarketListen);
  ipcMain.on(IPC.eveMarketListen, (event: IpcMainEvent, accelerators: unknown) => {
    if (!isTrustedSender(event)) return;
    site = event.sender;
    if (accelerators === null) market.clear();
    else market.set(accelerators);
  });

  // Os logs de chat: o site pergunta, e só quando a pessoa usa o addon de intel.
  let folder = logsPath.get() ?? findChatLogs([app.getPath("documents"), join(app.getPath("home"), "Documents"), join(app.getPath("home"), "OneDrive", "Documents")]);
  let logs = createEveChatLogs(folder);
  ipcMain.removeHandler(IPC.eveLogsFolder);
  ipcMain.handle(IPC.eveLogsFolder, async (event, choose: unknown) => {
    if (!isTrustedSender(event)) return "";
    const chosen = choose === true ? await chooseFolder() : null;
    if (chosen) {
      folder = findChatLogs([chosen]);
      logsPath.set(folder);
      logs = createEveChatLogs(folder);
    }
    return folder;
  });
  ipcMain.removeHandler(IPC.eveLogsRead);
  ipcMain.handle(IPC.eveLogsRead, (event, channels: unknown) =>
    isTrustedSender(event)
      ? logs.read(Array.isArray(channels) ? channels.filter((channel): channel is string => typeof channel === "string") : [])
      : { found: false, channels: [], system: null, lines: [] },
  );
}
