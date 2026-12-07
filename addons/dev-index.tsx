/*
  A lista do `npm run dev`: cada addon com as páginas dele, para a revisão abrir uma por uma. Não entra no build.
  A página de fundo, aberta numa aba, alimenta os painéis e a interface abertos em outras abas do mesmo addon.
*/
import "@shared/styles.css";
import type { Manifest } from "../vendor/overlay-kit/src/manifesto.ts";
import { createRoot } from "react-dom/client";

const manifests = Object.values(import.meta.glob<Manifest>("./*/manifest.json", { eager: true, import: "default" })).sort((a, b) => a.id.localeCompare(b.id));

function Index() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <header>
        <h1 className="font-display text-xl font-bold text-ink-100">Addons do EVE: modo de desenvolvimento</h1>
        <p className="mt-1 text-sm text-ink-400">
          Host de exemplo, com dados inventados. Abra a página de fundo de um addon numa aba e o painel ou a interface em outra: elas se falam como fariam pelo host.
          Em um painel, <code>?preview=1</code> mostra o exemplo da prévia.
        </p>
      </header>
      {manifests.map((manifest) => (
        <section key={manifest.id} className="flex flex-col gap-2 border border-line-strong bg-base-900 p-4">
          <h2 className="font-semibold text-ink-100">
            {manifest.name} <span className="text-xs text-ink-500">{manifest.id}</span>
          </h2>
          <p className="text-sm text-ink-400">{manifest.description}</p>
          <p className="text-xs text-ink-500">Permissões: {manifest.permissions.join(", ") || "nenhuma"}</p>
          <ul className="flex flex-wrap gap-3 text-sm text-brand-300">
            <li>
              <a href={`./${manifest.id}/${manifest.interface}`}>Interface</a>
            </li>
            {manifest.background ? (
              <li>
                <a href={`./${manifest.id}/${manifest.background}`}>Página de fundo</a>
              </li>
            ) : null}
            {manifest.panels.map((panel) => (
              <li key={panel.id}>
                <a href={`./${manifest.id}/${panel.url}`}>Painel: {panel.name}</a> (<a href={`./${manifest.id}/${panel.url}?preview=1`}>prévia</a>)
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Index />);
