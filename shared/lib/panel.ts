import { useMemo } from "react";
import { addonPages } from "../host/pages";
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
