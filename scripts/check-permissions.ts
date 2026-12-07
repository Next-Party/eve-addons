/*
  Confere, para cada addon, que o código só usa as permissões que o manifesto declara. Lê o código do addon e tudo o
  que ele importa de shared/ (menos shared/host, que é o contrato), procura as funções que chegam ao app e compara.
  Uso sem declarar: falha. Declarado sem uso: aviso. Rode com: npm run check:permissions
*/
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { validateManifest } from "../vendor/overlay-kit/src/manifesto.ts";
import { comparePermissions, type Source } from "./lib/permission-rules.ts";

const root = resolve(import.meta.dirname, "..");
const shared = join(root, "shared");
const host = join(shared, "host");
const EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

function walk(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function resolveImport(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@shared/")) base = join(shared, specifier.slice("@shared/".length));
  else if (specifier === "@shared") base = shared;
  else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier);
  else return null;
  if (/\.tsx?$/.test(base) && existsSync(base)) return base;
  for (const extension of EXTENSIONS) if (existsSync(base + extension)) return base + extension;
  return null;
}

/** O código do addon e o que ele importa, sem descer no contrato do host. */
function sourcesOf(addonDir: string): Source[] {
  const seen = new Set<string>();
  const queue = walk(join(addonDir, "src"));
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(/(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)) {
      const target = resolveImport(file, match[1]!);
      if (target && !target.startsWith(host + "\\") && !target.startsWith(host + "/") && !seen.has(target)) queue.push(target);
    }
  }
  return [...seen].sort().map((path) => ({ path: relative(root, path).replaceAll("\\", "/"), code: readFileSync(path, "utf8") }));
}

let failed = false;
const addonsDir = join(root, "addons");
for (const id of readdirSync(addonsDir).sort()) {
  const manifestPath = join(addonsDir, id, "manifest.json");
  if (!existsSync(manifestPath)) continue;
  const checked = validateManifest(JSON.parse(readFileSync(manifestPath, "utf8")));
  if (!checked.ok) {
    console.error(`✗ ${id}: manifesto inválido (rode npm run check:manifests)`);
    failed = true;
    continue;
  }
  const manifest = checked.value;
  const sources = sourcesOf(join(addonsDir, id));
  const report = comparePermissions(manifest.permissions, sources, manifest.panels.length > 0);
  for (const { path, why } of report.forbidden) console.error(`✗ ${id}: ${path}: ${why}`);
  for (const { permission, path, what } of report.missing) console.error(`✗ ${id}: usa "${permission}" sem declarar (${what}, em ${path})`);
  for (const permission of report.unused) console.warn(`! ${id}: declara "${permission}" e não usa`);
  if (report.forbidden.length > 0 || report.missing.length > 0) failed = true;
  else console.log(`✓ ${id}: ${manifest.permissions.join(", ") || "nenhuma permissão"} (${sources.length} arquivos lidos)`);
}

if (failed) process.exit(1);
