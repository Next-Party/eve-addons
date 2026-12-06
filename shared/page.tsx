import "./styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ComponentType, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { EveLocale } from "./host";
import { connectHost, type PageIdentity } from "./host/connect";
import { hostLocale } from "./host/page";
import { translate } from "./i18n";

const LOCALES: readonly EveLocale[] = ["pt-BR", "en", "es"];

/** Sem host não há idioma escolhido: vale o do navegador. */
function browserLocale(): EveLocale {
  const language = navigator.language;
  return LOCALES.find((locale) => language === locale || language.startsWith(`${locale}-`)) ?? (language.startsWith("pt") ? "pt-BR" : "en");
}

/**
 * Abre uma página de addon: liga o host, o cache das consultas e desenha. Interface, painel e página de fundo passam
 * todas por aqui, cada uma dizendo quem é.
 */
export function startPage(page: PageIdentity, App: ComponentType): void {
  document.body.dataset.role = page.role;
  const root = createRoot(document.getElementById("root")!);
  connectHost(page).then(
    () => {
      document.documentElement.lang = hostLocale();
      const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
      root.render(
        <StrictMode>
          <QueryClientProvider client={client}>
            <App />
          </QueryClientProvider>
        </StrictMode>,
      );
    },
    () => {
      // A página de fundo e os painéis não têm onde mostrar o aviso: só a interface fala.
      if (page.role === "interface") root.render(<p className="p-6 text-sm text-ink-300">{translate(browserLocale(), "common.hostMissing")}</p>);
    },
  );
}
