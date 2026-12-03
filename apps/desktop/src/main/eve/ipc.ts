import { app, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from "electron";
import { join } from "node:path";
import { IPC } from "../../shared/bridge";
import { createEveChatLogs } from "./chat-logs";
import { setupEveSwitcher } from "./client-switcher";
import { loadEveWindows, type EveWindowApi } from "./client-windows";

export interface EveDeps {
  appOrigin: string;
  isTrustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean;
  log: { warn(message: string): void };
}

/** Tudo o que os addons do EVE (ADR 0080) alcançam no PC: as janelas do jogo e a pasta de logs de chat. */
export function setupEve({ appOrigin, isTrustedSender, log }: EveDeps): void {
  // As outras contas em miniatura: koffi carregado só quando a pessoa abre.
  let windows: EveWindowApi | null | undefined;
  setupEveSwitcher({ appOrigin, api: () => (windows === undefined ? (windows = loadEveWindows()) : windows), isTrustedSender, log });

  // Os logs de chat: o site pergunta, e só quando a pessoa usa o addon de intel.
  const logs = createEveChatLogs(join(app.getPath("documents"), "EVE", "logs", "Chatlogs"));
  ipcMain.removeHandler(IPC.eveLogsRead);
  ipcMain.handle(IPC.eveLogsRead, (event, channels: unknown) =>
    isTrustedSender(event)
      ? logs.read(Array.isArray(channels) ? channels.filter((channel): channel is string => typeof channel === "string") : [])
      : { found: false, channels: [], system: null, lines: [] },
  );
}
