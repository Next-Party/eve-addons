import { OverlayShortcutRows } from "@shared/components/OverlayShortcutRows";
import { useT } from "@shared/i18n";
import { EveMarketView } from "./EveMarketView";

/** A interface do mercado: a mesma tela do painel, com o atalho que abre o mercado sobre o jogo. */
export function MarketInterface() {
  const t = useT();
  return (
    <div className="h-full overflow-y-auto">
      <EveMarketView />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 pb-8">
        <h2 className="text-base font-semibold text-ink-100">{t("eve.shortcutsTitle")}</h2>
        <div className="max-w-md">
          <OverlayShortcutRows ids={["market"]} />
        </div>
      </div>
    </div>
  );
}
