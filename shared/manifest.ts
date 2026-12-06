/*
  O formato do manifesto de um addon e a conferência dele. PROVISÓRIO: espelha o kit do Next-Party/overlay
  (packages/kit), que ainda não foi publicado; quando ele sair, este arquivo é trocado pelo import do kit.
  Não importa nada: os scripts da CI o leem direto no Node.
*/

/** O que um addon pode pedir ao app. A lista é fechada: o app nega o que não está no manifesto. */
export const PERMISSIONS = {
  "game.chatLogs": "Lê os logs de chat que o próprio jogo grava no PC, só dos canais que a pessoa escolheu.",
  "game.gameLogs": "Lê o log que o próprio jogo grava no PC (ataque à nave, asteroide esgotado).",
  "clipboard.onShortcut": "Lê a área de transferência só quando a pessoa aperta o atalho do addon.",
  "game.windows": "Lista as janelas do jogo, mostra miniaturas e traz para a frente a que a pessoa escolher.",
  shortcuts: "Recebe os atalhos de teclado do addon: o app lê a tecla e avisa o addon. Nunca manda tecla.",
  overlay: "Põe os painéis do addon na janela transparente por cima do jogo, sem recortar nem ler a tela dele.",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && Object.hasOwn(PERMISSIONS, value);
}

/** Um painel que o addon põe sobre o jogo. */
export interface ManifestPanel {
  /** Único dentro do addon, em kebab-case. */
  id: string;
  name: string;
  /** A página do painel, relativa ao manifesto. */
  url: string;
  /** Largura em px no tamanho 100%. */
  width: number;
  /** Onde nasce: fração do espaço livre da tela (0 = esquerda/em cima, 1 = direita/embaixo). */
  position: { x: number; y: number };
}

export interface Manifest {
  id: string;
  name: string;
  /** O jogo, em kebab-case ("eve-online"). */
  game: string;
  description: string;
  version: string;
  /** A página própria do addon (configuração, relatórios, histórico). Quem hospeda escolhe como exibir. */
  interface: string;
  panels: ManifestPanel[];
  /** A página sem tela que o host mantém aberta e escondida enquanto o addon está instalado: onde ficam os vigias. */
  background?: string;
  permissions: Permission[];
  /** O tema padrão, pelo id da pasta de temas do overlay. */
  theme?: string;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const MANIFEST_KEYS = ["id", "name", "game", "description", "version", "interface", "panels", "background", "permissions", "theme"];
const PANEL_KEYS = ["id", "name", "url", "width", "position"];

/** Nomes das outras páginas do addon nas mensagens: nenhum painel pode usar. */
export const RESERVED_PANEL_IDS = ["background", "interface", "panels"];

export const MAX_PANELS = 16;

export function isKebab(value: unknown, max = 64): value is string {
  return typeof value === "string" && value.length <= max && KEBAB.test(value);
}

/** https, http só na própria máquina ou caminho relativo; nada de javascript:, data: nem //outro-host. */
export function isAddonUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }
    if (url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  }
  return !value.startsWith("//") && !value.includes("\\") && !/\s/.test(value);
}

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const fraction = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const pixels = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function unknownKeys(value: Record<string, unknown>, allowed: string[], path: string, errors: string[]): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) errors.push(`${path}${key}: campo desconhecido`);
}

function validatePanel(value: unknown, index: number, errors: string[]): void {
  const path = `panels[${index}].`;
  if (!isObject(value)) {
    errors.push(`panels[${index}]: precisa ser um objeto`);
    return;
  }
  unknownKeys(value, PANEL_KEYS, path, errors);
  if (!isKebab(value.id)) errors.push(`${path}id: kebab-case, até 64 letras`);
  else if (RESERVED_PANEL_IDS.includes(value.id)) errors.push(`${path}id: "${value.id}" é reservado`);
  if (!text(value.name, 60)) errors.push(`${path}name: texto de 1 a 60 letras`);
  if (!isAddonUrl(value.url)) errors.push(`${path}url: https, http local ou caminho relativo`);
  if (!pixels(value.width, 40, 2000)) errors.push(`${path}width: inteiro de 40 a 2000`);
  const position = value.position;
  if (!isObject(position) || !fraction(position.x) || !fraction(position.y)) errors.push(`${path}position: { x, y } entre 0 e 1`);
  else unknownKeys(position, ["x", "y"], `${path}position.`, errors);
}

/** Confere o manifesto inteiro; as mensagens dizem o campo e o que faltou, para a revisão do PR. */
export function validateManifest(value: unknown): Validation<Manifest> {
  const errors: string[] = [];
  if (!isObject(value)) return { ok: false, errors: ["o manifesto precisa ser um objeto"] };
  unknownKeys(value, MANIFEST_KEYS, "", errors);
  if (!isKebab(value.id)) errors.push("id: kebab-case, até 64 letras");
  if (!text(value.name, 60)) errors.push("name: texto de 1 a 60 letras");
  if (!isKebab(value.game)) errors.push("game: kebab-case, até 64 letras");
  if (!text(value.description, 300)) errors.push("description: texto de 1 a 300 letras");
  if (typeof value.version !== "string" || !SEMVER.test(value.version)) errors.push("version: no formato 1.2.3");
  if (!isAddonUrl(value.interface)) errors.push("interface: https, http local ou caminho relativo");
  if (value.background !== undefined && !isAddonUrl(value.background)) errors.push("background: https, http local ou caminho relativo");
  if (value.theme !== undefined && !isKebab(value.theme)) errors.push("theme: o id de um tema, em kebab-case");

  const permissions = value.permissions;
  if (!Array.isArray(permissions)) {
    errors.push("permissions: uma lista (pode ser vazia)");
  } else {
    permissions.forEach((permission, index) => {
      if (!isPermission(permission)) errors.push(`permissions[${index}]: "${String(permission)}" não existe`);
    });
    if (new Set(permissions).size !== permissions.length) errors.push("permissions: repetida");
  }

  const panels = value.panels;
  if (!Array.isArray(panels)) {
    errors.push("panels: uma lista (pode ser vazia)");
  } else {
    if (panels.length > MAX_PANELS) errors.push(`panels: no máximo ${MAX_PANELS}`);
    panels.forEach((panel, index) => validatePanel(panel, index, errors));
    const ids = panels.map((panel: unknown) => (isObject(panel) ? panel.id : undefined));
    if (new Set(ids).size !== ids.length) errors.push("panels: id repetido");
    // Painel sobre o jogo é justamente a permissão "overlay": quem não a pede não põe nada lá.
    if (panels.length > 0 && Array.isArray(permissions) && !permissions.includes("overlay")) errors.push('permissions: quem tem painéis precisa pedir "overlay"');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: value as unknown as Manifest };
}
