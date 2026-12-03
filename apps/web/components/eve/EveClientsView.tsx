"use client";

import { useEffect, useState } from "react";
import { OverlayShortcutRows } from "@/components/eve/OverlayShortcutRows";
import { Notice } from "@/components/ui/Notice";
import { ToggleRow } from "@/components/ui/ToggleRow";
import { desktopEveClients } from "@/lib/desktop-bridge";
import { useEveClients } from "@/lib/eve-clients";
import { useT } from "@/lib/i18n";

/** As outras contas do EVE em miniatura (ADR 0080): liga, explica e avisa do risco. Quem abre a janela é o EveRouteWatcher. */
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
