/*
 * Importar e exportar todas as builds de uma vez, como o jogo faz em Fitting → Import & Export: o arquivo XML do EVE
 * (`<fittings><fitting name>…`) e o texto do EFT com várias builds seguidas. A build guardada aqui é sempre o EFT.
 */

/** Uma build lida de um arquivo ou de uma colagem, pronta para guardar. */
export interface FitText {
  name: string;
  eft: string;
}

/** O cabeçalho do EFT, "[Nave, Nome]". */
const HEADER = /^\s*\[([^,\]]+),\s*([^\]]*)\]\s*$/;
/** As vagas vazias que o jogo escreve no EFT, uma por vaga: "[Empty Low slot]". */
const EMPTY = /^\[Empty (Low|Med|High|Rig|Subsystem) slot\]$/i;
/** "Hobgoblin II x5": a quantidade fica no fim. */
const QUANTITY = /^(.*\S)\s+x(\d+)$/;

/** Várias builds coladas de uma vez: cada uma começa no seu "[Nave, Nome]". Texto antes da primeira é ignorado. */
export function splitEft(text: string): FitText[] {
  const fits: FitText[] = [];
  let current: string[] | null = null;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    // "[Empty Low slot]" também tem colchetes, mas não tem a vírgula do cabeçalho.
    if (HEADER.test(line) && !EMPTY.test(line.trim())) {
      if (current) fits.push(toFit(current));
      current = [line.trim()];
    } else if (current) {
      current.push(line.trimEnd());
    }
  }
  if (current) fits.push(toFit(current));
  return fits;
}

function toFit(lines: string[]): FitText {
  while (lines.length > 1 && lines.at(-1) === "") lines.pop();
  const header = HEADER.exec(lines[0]!);
  return { name: header?.[2]?.trim() || header?.[1]?.trim() || "", eft: lines.join("\n") };
}

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** As vagas do XML do jogo, na ordem em que o EFT as escreve. */
const SLOTS = ["low slot", "med slot", "hi slot", "rig slot", "subsystem slot"] as const;
const EMPTY_NAME = ["Low", "Med", "High"] as const;
const EMPTY_SLOT: Record<string, (typeof SLOTS)[number]> = { low: "low slot", med: "med slot", high: "hi slot", rig: "rig slot", subsystem: "subsystem slot" };

/**
 * As builds no arquivo XML que o jogo importa. O EFT separa as vagas por linha em branco, na ordem baixa, média, alta,
 * rigs e subsistemas; as linhas com quantidade ("x5") são drones (o primeiro bloco assim) ou carga. A vaga vazia
 * ("[Empty Low slot]") diz de que vaga é o bloco. A munição do módulo ("Launcher, Scourge") não vai: o arquivo do jogo
 * não a guarda.
 */
export function fitsToXml(fits: readonly { name: string; ship: string; eft: string }[]): string {
  const out = ['<?xml version="1.0" ?>', "<fittings>"];
  for (const fit of fits) {
    out.push(`  <fitting name="${escapeXml(fit.name)}">`, '    <description value=""/>', `    <shipType value="${escapeXml(fit.ship)}"/>`);
    out.push(...hardware(fit.eft).map((line) => `    ${line}`));
    out.push("  </fitting>");
  }
  out.push("</fittings>", "");
  return out.join("\n");
}

function hardware(eft: string): string[] {
  const blocks: string[][] = [[]];
  for (const line of eft.replace(/\r\n?/g, "\n").split("\n").slice(1)) {
    const clean = line.trim();
    if (clean === "") {
      if (blocks.at(-1)!.length > 0) blocks.push([]);
    } else blocks.at(-1)!.push(clean);
  }
  const lines: string[] = [];
  let slot = 0;
  let drones = false;
  for (const block of blocks.filter((items) => items.length > 0)) {
    if (block.every((item) => QUANTITY.test(item))) {
      for (const item of block) {
        const [, type, qty] = QUANTITY.exec(item)!;
        lines.push(`<hardware qty="${qty}" slot="${drones ? "cargo" : "drone bay"}" type="${escapeXml(type!)}"/>`);
      }
      drones = true;
      continue;
    }
    const empty = block.map((item) => EMPTY.exec(item)?.[1]?.toLowerCase()).find(Boolean);
    const name = empty ? EMPTY_SLOT[empty]! : SLOTS[Math.min(slot, SLOTS.length - 1)]!;
    slot = SLOTS.indexOf(name) + 1;
    block.forEach((item, index) => {
      if (EMPTY.test(item)) return;
      const type = item.split(",")[0]!.trim();
      lines.push(`<hardware slot="${name} ${index}" type="${escapeXml(type)}"/>`);
    });
  }
  return lines;
}

/** O arquivo XML do jogo virando EFT, uma build por `<fitting>`. Arquivo que não é do jogo: lista vazia. */
export function xmlToFits(xml: string): FitText[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return [];
  return [...doc.getElementsByTagName("fitting")].flatMap((fitting) => {
    const name = fitting.getAttribute("name")?.trim() ?? "";
    const ship = fitting.getElementsByTagName("shipType")[0]?.getAttribute("value")?.trim();
    if (!ship) return [];
    const slots = new Map<string, string[]>();
    const drones: string[] = [];
    const cargo: string[] = [];
    for (const item of fitting.getElementsByTagName("hardware")) {
      const type = item.getAttribute("type")?.trim();
      const slot = item.getAttribute("slot")?.trim().toLowerCase() ?? "";
      if (!type) continue;
      const qty = item.getAttribute("qty") ?? "1";
      if (slot === "drone bay" || slot === "fighter bay") drones.push(`${type} x${qty}`);
      else if (slot === "cargo") cargo.push(`${type} x${qty}`);
      else {
        const kind = SLOTS.find((prefix) => slot.startsWith(prefix));
        if (kind) slots.set(kind, [...(slots.get(kind) ?? []), type]);
      }
    }
    // Baixa, média e alta sempre aparecem (vazias como o jogo escreve): o bloco pela posição continua sendo a vaga certa.
    const modules = SLOTS.map((kind, index) => slots.get(kind) ?? (index < 3 ? [`[Empty ${EMPTY_NAME[index]} slot]`] : []));
    const sections = [...modules, drones, cargo].filter((items) => items.length > 0);
    const eft = [`[${ship}, ${name || ship}]`, ...sections.flatMap((items) => ["", ...items])].join("\n");
    return [{ name: name || ship, eft }];
  });
}

/** Um arquivo escolhido pela pessoa: o XML do jogo ou um texto com builds em EFT. */
export function readFitsFile(text: string): FitText[] {
  return text.trimStart().startsWith("<") ? xmlToFits(text) : splitEft(text);
}
