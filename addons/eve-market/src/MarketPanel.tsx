import { useT } from "@shared/i18n";
import { isPreview } from "@shared/lib/panel";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { sendTo, useFromBackground } from "@shared/lib/page-messages";
import { CloseIcon } from "@shared/ui/icons";
import { Button } from "@shared/ui/Button";
import { useEffect, useMemo } from "react";
import { MARKET_CLOSE, MARKET_OPEN } from "./EveMarketWatch";
import { EveMarketView } from "./EveMarketView";

/** O mercado sobre o jogo: abre e fecha pelo atalho. Voltar ao jogo fecha. */
export function MarketPanel() {
  const t = useT();
  const preview = useMemo(isPreview, []);
  const open = useFromBackground(MARKET_OPEN, false) || preview;
  useEffect(() => {
    if (!open || preview) return;
    // Aberto, o mercado é para usar: pega o mouse e o teclado (e aparece, se a sobreposição estava escondida).
    desktopOverlayInteract(true);
    const leave = () => sendTo("background", { type: MARKET_CLOSE });
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("blur", leave);
      desktopOverlayInteract(false);
    };
  }, [open, preview]);
  if (!open) return null;
  // Altura fixa: o motor mede o conteúdo, e um `h-full` mediria o próprio quadro (o painel ficava com 48 px).
  return (
    <div className="relative flex h-[680px] overflow-hidden bg-base-950">
      <EveMarketView />
      <Button size="icon" variant="ghost" aria-label={t("eve.marketClose")} title={t("eve.marketClose")} onClick={() => sendTo("background", { type: MARKET_CLOSE })} className="absolute top-3 right-5">
        <CloseIcon size={16} />
      </Button>
    </div>
  );
}
