import { isPreview, usePanelClose, usePanelOption } from "@shared/lib/panel";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { sendTo, useFromBackground } from "@shared/lib/page-messages";
import { useEffect, useMemo } from "react";
import { MARKET_CLOSE, MARKET_OPEN } from "./EveMarketWatch";
import { EveMarketView } from "./EveMarketView";
import { marketOptions } from "./eve-market";

const close = () => sendTo("background", { type: MARKET_CLOSE });

/** O mercado sobre o jogo: abre e fecha pelo atalho, ou pelo X no cabeçalho do card. Voltar ao jogo fecha. */
export function MarketPanel() {
  const preview = useMemo(isPreview, []);
  const open = useFromBackground(MARKET_OPEN, false) || preview;
  // Opções do painel no cartão do overlay: como cada item abre sobre o jogo.
  const everywhere = usePanelOption("everywhere", false);
  const period = usePanelOption<string>("period", "30");
  const hub = usePanelOption<string>("hub", "Jita");
  const options = useMemo(() => marketOptions(everywhere, period, hub), [everywhere, period, hub]);
  usePanelClose(close, open && !preview);
  useEffect(() => {
    if (!open || preview) return;
    // Aberto, o mercado é para usar: pega o mouse e o teclado (e aparece, se a sobreposição estava escondida).
    desktopOverlayInteract(true);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("blur", close);
      desktopOverlayInteract(false);
    };
  }, [open, preview]);
  if (!open) return null;
  // Altura fixa: o motor mede o conteúdo, e um `h-full` mediria o próprio quadro (o painel ficava com 48 px).
  return (
    <div className="relative flex h-[680px] overflow-hidden">
      <EveMarketView options={options} />
    </div>
  );
}
