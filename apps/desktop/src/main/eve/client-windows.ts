import type { KoffiLike } from "../../hook-host/watchdog";

/** Um cliente do EVE aberto: a janela e o personagem (do título "EVE - Nome"). */
export interface EveClient {
  hwnd: string;
  name: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** O pedaço do Windows que as miniaturas usam. HWND em decimal. */
export interface EveWindowApi {
  /** As janelas do jogo, com o personagem escolhido ou não. */
  list(): EveClient[];
  foreground(): string | null;
  activate(hwnd: string): void;
  /** Liga a miniatura ao vivo da janela inteira, no lugar dado (pixels físicos); devolve a função que tira. */
  thumbnail(destination: Buffer, hwnd: string, rect: Rect): (() => void) | null;
}

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const SW_RESTORE = 9;
/** Onde fica e se aparece. Sem `RECTSOURCE`: a miniatura é sempre a janela inteira (regra da CCP, ADR 0080). */
const DWM_TNP_RECTDESTINATION = 0x1;
const DWM_TNP_VISIBLE = 0x8;

/** `DWM_THUMBNAIL_PROPERTIES`, sem alinhamento: flags, destino, origem, opacidade, visível, só a área útil. */
export function thumbnailProperties({ x, y, width, height }: Rect): Buffer {
  const buffer = Buffer.alloc(45);
  buffer.writeUInt32LE(DWM_TNP_RECTDESTINATION | DWM_TNP_VISIBLE, 0);
  [x, y, x + width, y + height].forEach((value, index) => buffer.writeInt32LE(Math.round(value), 4 + index * 4));
  buffer.writeInt32LE(1, 37);
  return buffer;
}

/** `null` fora do Windows ou sem o koffi. `isGame` recebe o executável em minúsculas. */
export function loadEveWindows(
  isGame: (exe: string) => boolean = (exe) => exe === "exefile.exe",
  loadKoffi: () => KoffiLike = () => require("koffi") as KoffiLike,
): EveWindowApi | null {
  if (process.platform !== "win32") return null;
  try {
    const koffi = loadKoffi();
    const user32 = koffi.load("user32.dll");
    const kernel32 = koffi.load("kernel32.dll");
    const dwmapi = koffi.load("dwmapi.dll");
    const findWindowEx = user32.func("uintptr_t __stdcall FindWindowExW(uintptr_t parent, uintptr_t after, str16 className, str16 title)");
    const isWindowVisible = user32.func("int __stdcall IsWindowVisible(uintptr_t hwnd)");
    const isIconic = user32.func("int __stdcall IsIconic(uintptr_t hwnd)");
    const getWindowText = user32.func("int __stdcall GetWindowTextW(uintptr_t hwnd, _Out_ uint8_t *text, int max)");
    const getWindowThreadProcessId = user32.func("uint32_t __stdcall GetWindowThreadProcessId(uintptr_t hwnd, _Out_ uint32_t *pid)");
    const getForegroundWindow = user32.func("uintptr_t __stdcall GetForegroundWindow()");
    const setForegroundWindow = user32.func("int __stdcall SetForegroundWindow(uintptr_t hwnd)");
    const showWindowAsync = user32.func("int __stdcall ShowWindowAsync(uintptr_t hwnd, int cmd)");
    const openProcess = kernel32.func("uintptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)");
    const closeHandle = kernel32.func("int __stdcall CloseHandle(uintptr_t handle)");
    const queryImageName = kernel32.func("int __stdcall QueryFullProcessImageNameW(uintptr_t process, uint32_t flags, _Out_ uint8_t *name, _Inout_ uint32_t *size)");
    const registerThumbnail = dwmapi.func("int __stdcall DwmRegisterThumbnail(uintptr_t destination, uintptr_t source, _Out_ uintptr_t *thumbnail)");
    const updateThumbnail = dwmapi.func("int __stdcall DwmUpdateThumbnailProperties(uintptr_t thumbnail, const uint8_t *properties)");
    const unregisterThumbnail = dwmapi.func("int __stdcall DwmUnregisterThumbnail(uintptr_t thumbnail)");

    const exeOf = (hwnd: unknown): string => {
      const pid = [0];
      getWindowThreadProcessId(hwnd, pid);
      const handle = openProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid[0]);
      if (!handle) return "";
      try {
        const buffer = Buffer.alloc(2048);
        const size = [1024];
        if (!queryImageName(handle, 0, buffer, size)) return "";
        return buffer.toString("utf16le", 0, (size[0] ?? 0) * 2).split("\\").at(-1)?.toLowerCase() ?? "";
      } finally {
        closeHandle(handle);
      }
    };

    return {
      list() {
        const clients: EveClient[] = [];
        const text = Buffer.alloc(512);
        for (let hwnd = findWindowEx(0, 0, null, null); hwnd; hwnd = findWindowEx(0, hwnd, null, null)) {
          const title = text.toString("utf16le", 0, Number(getWindowText(hwnd, text, 256)) * 2);
          // O título primeiro: só abre o processo de quem pode ser o jogo.
          if (title.startsWith("EVE") && isWindowVisible(hwnd) && isGame(exeOf(hwnd))) clients.push({ hwnd: String(hwnd), name: title.replace(/^EVE\s*-\s*/, "") });
        }
        return clients;
      },
      foreground() {
        const hwnd = getForegroundWindow();
        return hwnd ? String(hwnd) : null;
      },
      activate(hwnd) {
        if (isIconic(BigInt(hwnd))) showWindowAsync(BigInt(hwnd), SW_RESTORE);
        setForegroundWindow(BigInt(hwnd));
      },
      thumbnail(destination, hwnd, rect) {
        const handle = [0n];
        if (registerThumbnail(destination.readBigUInt64LE(), BigInt(hwnd), handle) !== 0) return null;
        const thumbnail = handle[0];
        updateThumbnail(thumbnail, thumbnailProperties(rect));
        return () => void unregisterThumbnail(thumbnail);
      },
    };
  } catch {
    return null;
  }
}
