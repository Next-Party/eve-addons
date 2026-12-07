import { useEffect, useState } from "react";
import { desktopEveClients, desktopEveClientsList } from "@shared/host/desktop";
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
  // Os clientes abertos agora: a lista se atualiza enquanto a tela está aberta.
  const [clients, setClients] = useState<{ name: string; front: boolean }[] | null>(null);
  useEffect(() => {
    if (!inApp) return;
    let alive = true;
    const read = () => void desktopEveClientsList().then((list) => alive && setClients(list));
    read();
    const timer = window.setInterval(read, 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [inApp]);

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
        {inApp && clients ? (
          <section className="flex flex-col gap-2">
            <h2 className="text-base font-semibold text-ink-100">{t("eve.clientsOpenTitle", { count: clients.length })}</h2>
            {clients.length === 0 ? <p className="text-sm text-ink-400">{t("eve.clientsOpenEmpty")}</p> : null}
            <ul className="flex flex-col gap-1">
              {clients.map((client, index) => (
                <li key={`${client.name}-${index}`} className="flex items-center gap-2 rounded-[10px] bg-base-850 px-3 py-2 text-sm text-ink-200">
                  <span className="min-w-0 flex-1 truncate">{client.name || t("eve.clientsNoName")}</span>
                  {client.front ? <span className="rounded bg-brand-500/20 px-1.5 text-xs font-semibold text-brand-300">{t("eve.clientsFront")}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <p className="text-xs text-ink-500">{t("eve.clientsRisk")}</p>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
