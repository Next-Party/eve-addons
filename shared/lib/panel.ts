import { useMemo } from "react";
import { useFromBackground } from "./page-messages";
import { eveSampleState } from "./panel-sample";
import type { EvePanelSample } from "./eve-watch";

/**
 * O painel aberto como prévia (`?preview=1`): o editor do overlay mostra como ele fica, sem dados de verdade. Quando o
 * kit do overlay sair, o estado do painel (editando, prévia) vem dele.
 */
export function isPreview(): boolean {
  return new URLSearchParams(window.location.search).has("preview");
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
