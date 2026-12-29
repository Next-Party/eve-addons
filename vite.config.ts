import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname;
const addonsDir = join(root, "addons");

/** Cada addon é uma pasta com manifest.json; as páginas dele são os .html dessa pasta. */
function addons(): string[] {
  return readdirSync(addonsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && readdirSync(join(addonsDir, entry.name)).includes("manifest.json"))
    .map((entry) => entry.name);
}

function pages(): Record<string, string> {
  return Object.fromEntries(
    addons().flatMap((id) =>
      readdirSync(join(addonsDir, id))
        .filter((file) => file.endsWith(".html"))
        .map((file) => [`${id}/${file.replace(/\.html$/, "")}`, join(addonsDir, id, file)]),
    ),
  );
}

/** As permissões do manifesto de cada addon: a página não pede o que o host recusaria (shared/host/permissions.ts). */
function addonPermissions(): Record<string, string[]> {
  return Object.fromEntries(
    addons().map((id) => {
      const manifest = JSON.parse(readFileSync(join(addonsDir, id, "manifest.json"), "utf8")) as { permissions?: unknown };
      return [id, Array.isArray(manifest.permissions) ? manifest.permissions.filter((item): item is string => typeof item === "string") : []];
    }),
  );
}

/**
 * Os atalhos do manifesto de cada addon (`shortcuts`): a interface mostra o nome e a tecla padrão de cada um
 * (shared/host/declared-shortcuts.ts). O manifesto não chega à página pelo host.
 */
function addonShortcuts(): Record<string, unknown[]> {
  return Object.fromEntries(
    addons().map((id) => {
      const manifest = JSON.parse(readFileSync(join(addonsDir, id, "manifest.json"), "utf8")) as { shortcuts?: unknown };
      return [id, Array.isArray(manifest.shortcuts) ? manifest.shortcuts : []];
    }),
  );
}

/**
 * O jogo.json que quem hospeda lê (o site e o programa de Windows): o da raiz, com os addons na ordem dele e, no fim,
 * toda pasta de addon que ainda não estiver lá. Criar a pasta basta para o addon entrar na lista, sem versão nova de
 * quem hospeda (ADR 0092 do NextParty). Pasta listada que não existe sai.
 */
export function gameJson(): string {
  const base = JSON.parse(readFileSync(join(root, "jogo.json"), "utf8")) as { addons?: unknown };
  const folders = addons();
  const listed = Array.isArray(base.addons) ? base.addons.filter((id): id is string => typeof id === "string" && folders.includes(id)) : [];
  return `${JSON.stringify({ ...base, addons: [...listed, ...folders.filter((id) => !listed.includes(id)).sort()] }, null, 2)}
`;
}

/** O manifesto vai junto com as páginas: quem hospeda lê dist/<addon>/manifest.json e dist/jogo.json. */
function manifests(): Plugin {
  return {
    name: "eve-addons-manifests",
    // No desenvolvimento, o jogo.json sai da mesma conta (a raiz do servidor é a pasta addons).
    configureServer(server) {
      server.middlewares.use("/jogo.json", (_request, response) => {
        response.setHeader("Content-Type", "application/json; charset=utf-8");
        response.setHeader("Access-Control-Allow-Origin", "*");
        response.end(gameJson());
      });
    },
    generateBundle() {
      for (const id of addons()) {
        this.emitFile({ type: "asset", fileName: `${id}/manifest.json`, source: readFileSync(join(addonsDir, id, "manifest.json"), "utf8") });
      }
      this.emitFile({ type: "asset", fileName: "jogo.json", source: gameJson() });
    },
  };
}

export default defineConfig({
  root: addonsDir,
  // Endereços relativos: o mesmo build serve em qualquer pasta (eve.nextpartyapp.com/<addon>/ ou outra).
  base: "./",
  publicDir: join(root, "public"),
  plugins: [react(), tailwindcss(), manifests()],
  define: { __ADDON_PERMISSIONS__: JSON.stringify(addonPermissions()), __ADDON_SHORTCUTS__: JSON.stringify(addonShortcuts()) },
  resolve: { alias: { "@shared": resolve(root, "shared") } },
  // Com um host de verdade na frente, as páginas falam com o serviço (server/) rodando neste PC.
  server: { port: 5180, fs: { allow: [root] }, proxy: { "/api": "http://127.0.0.1:8080" } },
  build: {
    outDir: join(root, "dist"),
    emptyOutDir: true,
    // Com versão no caminho: em 29/12/2026 a Cloudflare guardou respostas 404 dos endereços em assets/. Se acontecer de
    // novo, suba o número. Precisa continuar debaixo de assets/, que é o que o servidor deixa em cache longo.
    assetsDir: "assets/v2",
    // O index.html da pasta addons é só a lista do modo de desenvolvimento: fica fora do build.
    rollupOptions: { input: pages() },
  },
});
