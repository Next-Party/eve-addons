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
  resolve: { alias: { "@shared": resolve(root, "shared") } },
  server: { port: 5180, fs: { allow: [root] } },
  build: {
    outDir: join(root, "dist"),
    emptyOutDir: true,
    // O index.html da pasta addons é só a lista do modo de desenvolvimento: fica fora do build.
    rollupOptions: { input: pages() },
  },
});
