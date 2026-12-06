/*
  Cor escrita só no tema (shared/theme): o código dos addons e de shared/ usa as variáveis, para quem troca o tema
  trocar tudo. Procura hex, rgb(), hsl() e as cores com nome do Tailwind. Rode com: npm run check:colors
*/
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const theme = join(root, "shared", "theme");

const RULES: { pattern: RegExp; what: string }[] = [
  { pattern: /#[0-9a-f]{3,8}\b(?![\w-])/i, what: "cor em hex" },
  { pattern: /\b(?:rgba?|hsla?|oklch|lab|lch)\(/i, what: "cor em função" },
  {
    pattern: /\b(?:bg|text|border|ring|outline|shadow|fill|stroke|from|to|via|divide|accent|decoration|caret)-(?:black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)\b/,
    what: "cor do Tailwind fora do tema",
  },
];

function walk(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (name === "node_modules" || path === theme) return [];
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(tsx?|css|html)$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== "dev-host.ts" ? [path] : [];
  });
}

let failed = false;
for (const file of [...walk(join(root, "addons")), ...walk(join(root, "shared"))]) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    // Comentário pode citar uma cor ao explicar.
    const code = line.replace(/\/\*.*?\*\/|\/\/.*$/g, "");
    for (const { pattern, what } of RULES) {
      if (pattern.test(code)) {
        console.error(`✗ ${relative(root, file).replaceAll("\\", "/")}:${index + 1}: ${what}: ${line.trim()}`);
        failed = true;
      }
    }
  });
}

if (failed) process.exit(1);
console.log("✓ nenhuma cor fora do tema");
