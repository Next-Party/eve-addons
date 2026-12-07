/*
  Copia o kit dos addons e o tema do EVE do Next-Party/overlay para vendor/overlay-kit, presos a um commit.

    node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>

  Lê os arquivos do commit pelo git (não da pasta de trabalho): o que entra aqui é exatamente o que está publicado.
  Vai sem os testes. Use o mesmo commit que o programa que hospeda os addons usa, para os dois falarem o mesmo
  protocolo.
*/
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [clone, commitArg] = process.argv.slice(2);
if (!clone || !commitArg) {
  console.error("uso: node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>");
  process.exit(1);
}

const target = resolve(import.meta.dirname, "..", "vendor", "overlay-kit");
const git = (...args: string[]) => execFileSync("git", ["-C", clone, ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const commit = git("rev-parse", "--verify", `${commitArg}^{commit}`).trim();
const show = (path: string) => git("show", `${commit}:${path}`);

const kitFiles = git("ls-tree", "--name-only", commit, "packages/kit/src/")
  .split("\n")
  .map((line) => line.trim())
  .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts") && !path.endsWith("/testes-janela.ts"));

rmSync(target, { recursive: true, force: true });
mkdirSync(join(target, "src"), { recursive: true });
mkdirSync(join(target, "temas", "eve"), { recursive: true });
for (const path of kitFiles) writeFileSync(join(target, "src", path.slice("packages/kit/src/".length)), show(path));
writeFileSync(join(target, "manifesto.schema.json"), show("packages/kit/manifesto.schema.json"));
for (const file of ["tema.css", "tema.json"]) writeFileSync(join(target, "temas", "eve", file), show(`temas/eve/${file}`));
writeFileSync(
  join(target, "README.md"),
  `# Kit do overlay (cópia presa a um commit)

Copiado de [Next-Party/overlay](https://github.com/Next-Party/overlay) no commit \`${commit}\`. Não edite aqui:
mude no repositório do overlay e copie de novo com

    node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>

- \`src/\`: \`packages/kit/src\` sem os testes (o manifesto, o protocolo e o SDK das páginas, \`painel.ts\`);
- \`manifesto.schema.json\`: o formato do manifesto;
- \`temas/eve/\`: o tema do EVE, a fonte das cores de todas as páginas.
`,
);

console.log(`Kit do overlay em ${commit}: ${kitFiles.length} arquivos.`);
