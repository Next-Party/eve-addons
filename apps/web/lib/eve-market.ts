import { ADDON_OVERLAY_CHANNEL, type AddonOverlayRequest, type AddonOverlayUpdate } from "./addon-session";
import { api } from "./api";

/** A faixa do gráfico: do menor ao maior preço, com folga. A partir do zero, mudança nenhuma apareceria. */
export function priceScale(prices: readonly number[]): { low: number; high: number } {
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  const room = (max - min) * 0.1 || max * 0.05 || 1;
  return { low: Math.max(0, min - room), high: max + room };
}

/** Quanto mudou do primeiro ao último dia (0.1 = 10%). */
export function priceChange(prices: readonly number[]): number {
  const first = prices[0];
  return first ? prices.at(-1)! / first - 1 : 0;
}

/** O que a janela do jogo pode pedir ao site: ela não tem sessão. */
export const isMarketPath = (path: unknown): path is string => typeof path === "string" && /^\/api\/v1\/me\/eve\/market\/\d+(\/places)?$/.test(path);

const ANSWER_MS = 30_000;

/** Lê o mercado; na janela sobre o jogo, pela do site. */
export function marketGet<T>(path: string): Promise<T> {
  if (window.location.pathname !== "/overlay") return api.get<T>(path);
  return new Promise<T>((resolve, reject) => {
    const bus = new BroadcastChannel(ADDON_OVERLAY_CHANNEL);
    const id = crypto.randomUUID();
    const finish = (answer: () => void) => {
      window.clearTimeout(timer);
      bus.close();
      answer();
    };
    const timer = window.setTimeout(() => finish(() => reject(new Error("market"))), ANSWER_MS);
    bus.onmessage = ({ data }: MessageEvent<AddonOverlayUpdate>) => {
      if (data?.kind !== "eve-market" || data.id !== id) return;
      finish(() => (data.ok ? resolve(data.data as T) : reject(new Error("market"))));
    };
    bus.postMessage({ kind: "eve-market", id, path } satisfies AddonOverlayRequest);
  });
}
