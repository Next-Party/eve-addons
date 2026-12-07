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

/** O manifesto vai junto com as páginas: quem hospeda lê dist/<addon>/manifest.json. */
function manifests(): Plugin {
  return {
    name: "eve-addons-manifests",
    apply: "build",
    generateBundle() {
      for (const id of addons()) {
        this.emitFile({ type: "asset", fileName: `${id}/manifest.json`, source: readFileSync(join(addonsDir, id, "manifest.json"), "utf8") });
      }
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
  server: { port: 5180, fs: { allow: [root] } },
  build: {
    outDir: join(root, "dist"),
    emptyOutDir: true,
    // O index.html da pasta addons é só a lista do modo de desenvolvimento: fica fora do build.
    rollupOptions: { input: pages() },
  },
});
