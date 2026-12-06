import { useEffect, useState } from "react";
import { desktopEveClients } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { useEveClients } from "./eve-clients";
import { Notice } from "@shared/ui/Notice";
import { ToggleRow } from "@shared/ui/ToggleRow";
import { OverlayShortcutRows } from "@shared/components/OverlayShortcutRows";

/** As outras contas do EVE em miniatura (ADR 0080): liga, explica e avisa do risco. Quem abre a janela é a página de fundo (ClientsWatch). */
export function EveClientsView() {
  const t = useT();
  const { on, setOn } = useEveClients();
  const [inApp, setInApp] = useState<boolean | null>(null);
  useEffect(() => setInApp(desktopEveClients() !== null), []);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.clientsTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.clientsLead")}</p>
        </header>
        {inApp === false ? <Notice tone="warning">{t("eve.clientsNeedsApp")}</Notice> : null}
        {inApp ? (
          <div className="flex flex-col gap-2">
            <ToggleRow label={t("eve.clientsToggle")} description={t("eve.clientsToggleDescription")} checked={on} onChange={setOn} />
            <OverlayShortcutRows ids={["clients"]} />
          </div>
        ) : null}
        <Notice tone="warning">{t("eve.clientsRisk")}</Notice>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
