import type { Permission } from "../../vendor/overlay-kit/src/permissoes.ts";

/**
 * Como a CI enxerga, no código, o que um addon pede ao app. Toda chegada ao app passa por shared/host/desktop: cada
 * função de lá pede uma ou mais permissões. Ler o log do jogo é a mesma leitura dos logs de chat com o segundo
 * argumento (`read(canais, true)`), por isso tem regra própria.
 */
export const CAPABILITIES: { pattern: RegExp; permissions: Permission[]; what: string }[] = [
  { pattern: /\bdesktopEveLogs\b/, permissions: ["game.chatLogs"], what: "desktopEveLogs (logs de chat)" },
  { pattern: /\bdesktopEveLogFolder\b/, permissions: ["game.chatLogs"], what: "desktopEveLogFolder (pasta dos logs)" },
  { pattern: /\b\w*[lL]ogs\??\.read\(\s*[^,()]+,\s*[^)\s]/, permissions: ["game.gameLogs"], what: "read(canais, jogo) (log do jogo)" },
  { pattern: /\bdesktopEveScan\b/, permissions: ["clipboard.onShortcut", "shortcuts"], what: "desktopEveScan (área de transferência pelo atalho)" },
  { pattern: /\bdesktopEveAlert\b/, permissions: ["shortcuts"], what: "desktopEveAlert (atalhos dos avisos)" },
  { pattern: /\bdesktopEveMarket\b/, permissions: ["shortcuts"], what: "desktopEveMarket (atalho do mercado)" },
  { pattern: /\bdesktopAddonShortcut\b/, permissions: ["shortcuts"], what: "desktopAddonShortcut (atalho do addon pelo nome)" },
  { pattern: /\bdesktopEveClients\b/, permissions: ["game.windows", "shortcuts"], what: "desktopEveClients (janelas do jogo)" },
  { pattern: /\bdesktopEveClientsList\b/, permissions: ["game.windows"], what: "desktopEveClientsList (lista das janelas do jogo)" },
  { pattern: /\bdesktopOverlayInteract\b/, permissions: ["overlay"], what: "desktopOverlayInteract (mouse e teclado sobre o jogo)" },
];

/** Jeitos de chegar ao app sem passar pelas funções acima: a checagem não enxergaria, então é proibido. */
export const FORBIDDEN: { pattern: RegExp; why: string }[] = [
  { pattern: /\beveHost\(\)\s*\.\s*desktop\b/, why: "eveHost().desktop direto: use shared/host/desktop" },
  { pattern: /\bwindow\s*\.\s*nextparty/i, why: "a ponte do app direto: use shared/host" },
  { pattern: /\boverlayBridge\b|\bconnectPanel\b/, why: "a conexão com o host direto: use shared/host" },
  { pattern: /\bipcRenderer\b|\brequire\(\s*["']electron["']\s*\)/, why: "Electron direto: o addon roda como página, sem acesso ao app" },
];

/** Tira comentários e textos, para um nome citado num comentário não contar como uso. */
export function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

export interface Source {
  path: string;
  code: string;
}

export interface Finding {
  permission: Permission;
  path: string;
  what: string;
}

/** O que o código usa, com o arquivo e a função que mostram o uso. */
export function usedPermissions(sources: readonly Source[]): { used: Finding[]; forbidden: { path: string; why: string }[] } {
  const used: Finding[] = [];
  const forbidden: { path: string; why: string }[] = [];
  for (const { path, code } of sources) {
    const plain = stripComments(code);
    for (const { pattern, permissions, what } of CAPABILITIES) {
      if (pattern.test(plain)) for (const permission of permissions) used.push({ permission, path, what });
    }
    for (const { pattern, why } of FORBIDDEN) if (pattern.test(plain)) forbidden.push({ path, why });
  }
  return { used, forbidden };
}

export interface Report {
  /** Usada sem estar no manifesto: a CI falha. */
  missing: Finding[];
  /** No manifesto sem uso: só aviso (permissão a mais é pedir confiança à toa). */
  unused: Permission[];
  forbidden: { path: string; why: string }[];
}

export function comparePermissions(declared: readonly Permission[], sources: readonly Source[], hasPanels: boolean): Report {
  const { used, forbidden } = usedPermissions(sources);
  const missing = used.filter((finding) => !declared.includes(finding.permission));
  const usedSet = new Set(used.map((finding) => finding.permission));
  // Painel sobre o jogo é a permissão "overlay": o validador do manifesto já exige uma com a outra.
  if (hasPanels) usedSet.add("overlay");
  const unused = declared.filter((permission) => !usedSet.has(permission));
  return { missing, unused, forbidden };
}
