/*
  Confere o manifest.json de cada addon: o formato (o validador do kit do overlay, em vendor/overlay-kit), que o id é o nome da pasta, que o jogo é o
  EVE e que cada página citada existe. Rode com: npm run check:manifests
*/
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { validateManifest } from "../vendor/overlay-kit/src/manifesto.ts";

const addonsDir = resolve(import.meta.dirname, "..", "addons");
let failed = false;
let count = 0;

for (const id of readdirSync(addonsDir).sort()) {
  const folder = join(addonsDir, id);
  if (!statSync(folder).isDirectory()) continue;
  const path = join(folder, "manifest.json");
  const errors: string[] = [];
  if (!existsSync(path)) {
    errors.push("falta o manifest.json");
  } else {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      errors.push(`não é JSON: ${(error as Error).message}`);
    }
    const checked = raw === undefined ? null : validateManifest(raw);
    if (checked && !checked.ok) errors.push(...checked.errors);
    if (checked?.ok) {
      const manifest = checked.value;
      if (manifest.id !== id) errors.push(`id "${manifest.id}" diferente da pasta "${id}"`);
      if (manifest.game !== "eve-online") errors.push(`game: este repositório é de addons do EVE ("eve-online")`);
      // Aqui as páginas são do próprio repositório: caminho relativo, e o arquivo precisa existir.
      const pages = [manifest.interface, ...(manifest.background ? [manifest.background] : []), ...manifest.panels.map((panel) => panel.url)];
      for (const page of pages) {
        if (/^[a-z]+:/i.test(page) || page.startsWith("/")) errors.push(`${page}: use um caminho relativo à pasta do addon`);
        else if (!existsSync(join(folder, page))) errors.push(`${page}: a página não existe`);
      }
      count += 1;
    }
  }
  for (const error of errors) console.error(`✗ ${id}: ${error}`);
  if (errors.length > 0) failed = true;
  else console.log(`✓ ${id}`);
}

if (failed) process.exit(1);
console.log(`${count} manifestos válidos.`);
