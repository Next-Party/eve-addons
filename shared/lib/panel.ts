import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { addonPages, showRows } from "../host/pages";
import { useFromBackground } from "./page-messages";
import { eveSampleState } from "./panel-sample";
import type { EvePanelSample } from "./eve-watch";

/**
 * O painel aberto como prévia: a cópia do cartão de opções do overlay (o motor avisa pelo kit) ou, no desenvolvimento,
 * o endereço com `?preview=1`. Mostra o exemplo, sem dados de verdade.
 */
export function isPreview(): boolean {
  if (new URLSearchParams(window.location.search).has("preview")) return true;
  try {
    return addonPages().preview;
  } catch {
    return false;
  }
}

/** O que o painel mostra: o que a página de fundo publicou com esse tipo ou, na prévia, o exemplo. */
export function usePanelState<T>(type: string, sample: (state: EvePanelSample) => T): T | null {
  const preview = useMemo(isPreview, []);
  // O exemplo nasce uma vez: a idade dos avisos não precisa andar na prévia.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const example = useMemo(() => (preview ? sample(eveSampleState(Date.now())) : null), [preview]);
  const live = useFromBackground<T | null>(type, null);
  return preview ? example : live;
}

const NONE: Readonly<Record<string, never>> = Object.freeze({});

function currentOptions(): Readonly<Record<string, boolean | number | string | readonly string[]>> {
  try {
    return addonPages().options();
  } catch {
    return NONE;
  }
}

function subscribeOptions(onChange: () => void): () => void {
  try {
    return addonPages().onOptions(onChange);
  } catch {
    return () => undefined;
  }
}

/**
 * Uma opção do painel que a pessoa ajusta no cartão de opções do overlay (`settings` do manifesto). `fallback` é o
 * padrão do manifesto: vale fora do overlay e enquanto o motor não mandou nada.
 */
export function usePanelOption<T extends boolean | number | string>(id: string, fallback: T): T {
  const options = useSyncExternalStore(subscribeOptions, currentOptions, currentOptions);
  const value = options[id];
  return typeof value === typeof fallback ? (value as T) : fallback;
}

/**
 * Uma opção de várias escolhas do painel (`multi`): a lista marcada, na ordem em que a pessoa marcou. `fallback` é o
 * padrão do manifesto.
 */
export function usePanelList(id: string, fallback: readonly string[]): readonly string[] {
  const options = useSyncExternalStore(subscribeOptions, currentOptions, currentOptions);
  const value = options[id];
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as readonly string[]) : fallback;
}

/**
 * A opção "Linhas" de um painel: mostra só as primeiras `rows` linhas da caixa e o resto rola por dentro, com a barra
 * fina e as bordas em degradê do kit. `rows` 0 (ou "Todas") não limita. Mede de novo a cada desenho (`deps`).
 */
export function useShowRows(box: RefObject<HTMLElement | null>, rows: number, deps: readonly unknown[], rowSelector?: string): void {
  useLayoutEffect(() => {
    if (box.current) showRows(box.current, rows, rowSelector);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, rowSelector, ...deps]);
}

/**
 * O X no cabeçalho do card do overlay, para o painel que abre e fecha (pelo atalho): com `enabled`, o motor mostra o X
 * e o clique chama `onClose`. Fecha sem a pessoa precisar abrir o card recolhido.
 */
export function usePanelClose(onClose: () => void, enabled: boolean): void {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!enabled) return;
    try {
      return addonPages().onClose?.(() => latest.current());
    } catch {
      return undefined;
    }
  }, [enabled]);
}
