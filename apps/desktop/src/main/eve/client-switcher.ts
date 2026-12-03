import { BrowserWindow, ipcMain, screen, type IpcMainEvent } from "electron";
import { IPC } from "../../shared/bridge";
import { createOverlayShortcuts } from "../overlay-shortcuts";
import type { EveClient, EveWindowApi } from "./client-windows";

/**
 * As outras contas do EVE em miniatura (ADR 0080): uma janela sempre no topo com cada cliente ao vivo; clicar traz o
 * cliente para a frente. O que a CCP tolera é isto e só isto: o cliente inteiro, pequeno e para ver. Nada aqui recorta o
 * jogo, manda tecla ou clique para ele.
 */

export const SWITCHER_PATH = "/overlay/eve-clients";
export const NEXT_CLIENT_ACCELERATOR = "CommandOrControl+Shift+PageDown";

/** Medidas em DIP; o rótulo de cada um é desenhado pela página, com as mesmas contas. */
export const TILE = { width: 240, label: 20, image: 135 } as const;
const TILE_HEIGHT = TILE.label + TILE.image;
const REFRESH_MS = 1_000;

/** Em qual miniatura o ponto caiu (o rótulo é para arrastar). */
export function tileAt(y: number, count: number): number | null {
  const index = Math.floor(y / TILE_HEIGHT);
  return index >= 0 && index < count && y - index * TILE_HEIGHT >= TILE.label ? index : null;
}

/** O cliente depois do que está na frente; o primeiro, se nenhum está. */
export function nextClient(clients: readonly EveClient[], foreground: string | null): EveClient | null {
  return clients[(clients.findIndex((client) => client.hwnd === foreground) + 1) % clients.length] ?? null;
}

export interface EveSwitcherDeps {
  appOrigin: string;
  api(): EveWindowApi | null;
  isTrustedSender(event: IpcMainEvent): boolean;
  log: { warn(message: string): void };
}

/** Liga `window.nextpartyDesktop.eveClients` (abrir e fechar). */
export function setupEveSwitcher(deps: EveSwitcherDeps): void {
  let win: BrowserWindow | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let clients: EveClient[] = [];
  let remove: (() => void)[] = [];

  const shortcuts = createOverlayShortcuts(
    [
      {
        fallback: NEXT_CLIENT_ACCELERATOR,
        run: () => {
          const api = deps.api();
          const next = api && nextClient(clients, api.foreground());
          if (next) api.activate(next.hwnd);
        },
      },
    ],
    deps.log.warn,
  );

  const clear = (): void => {
    for (const unregister of remove) unregister();
    remove = [];
  };

  const refresh = (api: EveWindowApi): void => {
    if (!win || win.isDestroyed()) return;
    const found = api.list().sort((a, b) => a.name.localeCompare(b.name) || a.hwnd.localeCompare(b.hwnd));
    // Os nomes vão no `#`, que não chega ao servidor. A cada volta: a página que ainda está subindo perde o primeiro.
    const names = `#${encodeURIComponent(JSON.stringify(found.map((client) => client.name)))}`;
    win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(names)}`).catch(() => undefined);
    if (JSON.stringify(found) === JSON.stringify(clients)) return;
    clients = found;
    clear();
    // Com uma conta só não há para onde trocar.
    if (clients.length < 2) {
      win.hide();
      return;
    }
    win.setContentSize(TILE.width, clients.length * TILE_HEIGHT);
    const scale = screen.getDisplayMatching(win.getBounds()).scaleFactor;
    const destination = win.getNativeWindowHandle();
    clients.forEach(({ hwnd }, index) => {
      const rect = { x: 0, y: (index * TILE_HEIGHT + TILE.label) * scale, width: TILE.width * scale, height: TILE.image * scale };
      const unregister = api.thumbnail(destination, hwnd, rect);
      if (unregister) remove.push(unregister);
    });
    win.showInactive();
  };

  const close = (): void => {
    if (timer) clearInterval(timer);
    timer = null;
    clear();
    clients = [];
    shortcuts.clear();
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
  };

  const open = (accelerators: unknown): void => {
    shortcuts.set(accelerators);
    if (win) return;
    const api = deps.api();
    if (!api) {
      deps.log.warn("Contas do EVE: sem acesso às janelas do Windows.");
      return;
    }
    const created = new BrowserWindow({
      show: false,
      width: TILE.width,
      height: TILE_HEIGHT,
      useContentSize: true,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      backgroundColor: "#0b0d14",
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false },
    });
    win = created;
    created.setAlwaysOnTop(true, "screen-saver");
    created.on("closed", () => {
      if (win === created) close();
    });
    // Mudou de monitor: a escala das miniaturas pode ser outra.
    created.on("moved", () => {
      clients = [];
    });
    created.webContents.on("before-mouse-event", (_event, mouse) => {
      if (mouse.type !== "mouseDown" || mouse.button !== "left") return;
      const index = tileAt(mouse.y, clients.length);
      const client = index === null ? null : clients[index];
      if (client) api.activate(client.hwnd);
    });
    created.loadURL(`${deps.appOrigin}${SWITCHER_PATH}`).then(
      () => {
        if (win !== created) return;
        refresh(api);
        timer = setInterval(() => refresh(api), REFRESH_MS);
      },
      (error: unknown) => deps.log.warn(`Contas do EVE: a página não carregou (${String(error)}).`),
    );
  };

  ipcMain.removeAllListeners(IPC.eveClientsOpen);
  ipcMain.on(IPC.eveClientsOpen, (event: IpcMainEvent, accelerators: unknown) => {
    if (deps.isTrustedSender(event)) open(accelerators);
  });
  ipcMain.removeAllListeners(IPC.eveClientsClose);
  ipcMain.on(IPC.eveClientsClose, (event: IpcMainEvent) => {
    if (deps.isTrustedSender(event)) close();
  });
}
