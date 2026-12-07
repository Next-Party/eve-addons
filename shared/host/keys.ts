import type { EveRecorderInput, EveRecorderResult, EveRecorderState, OverlayShortcut } from "./index";

/**
 * Os atalhos no formato da página (`Ctrl+Alt+KeyV`, o `code` do teclado) e as contas que só dependem dele: o nome
 * para mostrar, o formato que o app registra no Windows e o gravador. Rodam aqui, sem perguntar ao host: o editor de
 * atalhos chama a cada tecla.
 */

/** Os atalhos de quem hospeda até ele responder. */
export const FALLBACK_SHORTCUTS: Record<OverlayShortcut, string> = {
  edit: "Ctrl+Shift+Space",
  hide: "Ctrl+Shift+PageUp",
  clients: "Ctrl+Shift+PageDown",
  scan: "Ctrl+Alt+KeyV",
  report: "Ctrl+Alt+KeyB",
  market: "Ctrl+Alt+KeyM",
  help: "Ctrl+Alt+KeyN",
  suspect: "Ctrl+Alt+KeyG",
  route: "Ctrl+Alt+KeyR",
};

const MODIFIERS = ["Ctrl", "Alt", "Shift", "Meta"] as const;
const MODIFIER_CODES: Record<string, (typeof MODIFIERS)[number]> = {
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  MetaLeft: "Meta",
  MetaRight: "Meta",
};

interface Parsed {
  modifiers: Set<string>;
  key: string;
}

function parse(accelerator: string): Parsed | null {
  const parts = accelerator.split("+").filter(Boolean);
  const key = parts.pop();
  if (!key || parts.some((part) => !MODIFIERS.includes(part as (typeof MODIFIERS)[number]))) return null;
  return { modifiers: new Set(parts), key };
}

/** O nome curto da tecla: `KeyV` vira `V`, `Digit1` vira `1`, `Numpad1` vira `Num 1`. */
function keyLabel(key: string): string {
  return /^Key([A-Z])$/.exec(key)?.[1] ?? /^Digit([0-9])$/.exec(key)?.[1] ?? key.replace(/^Numpad([0-9])$/, "Num $1").replace(/^Arrow/, "");
}

/** As teclas, uma a uma, para desenhar cada uma no seu chip: `["Ctrl", "Alt", "V"]`. */
export function acceleratorKeys(accelerator: string): string[] {
  const parsed = parse(accelerator);
  if (!parsed) return [];
  return [...MODIFIERS.filter((name) => parsed.modifiers.has(name)), keyLabel(parsed.key)];
}

export function formatAccelerator(accelerator: string): string {
  return acceleratorKeys(accelerator).join(" + ");
}

const FUNCTION_KEY = /^F(?:[1-9]|1[0-9]|2[0-4])$/;

/**
 * O atalho no formato que o app registra no Windows; vazio se não servir: tecla comum sem Ctrl, Alt ou Win deixaria
 * de funcionar no PC inteiro. O app confere de novo do lado dele.
 */
export function toElectron(accelerator: string): string {
  const parsed = parse(accelerator);
  if (!parsed) return "";
  const { modifiers, key } = parsed;
  const named = /^(Space|PageUp|PageDown|Home|End|Insert|Delete)$/.test(key) || FUNCTION_KEY.test(key) ? key : null;
  const electronKey = named ?? /^(?:Key|Digit|Arrow)(.+)$/.exec(key)?.[1] ?? (/^Numpad([0-9])$/.exec(key) ? `num${key.slice(6)}` : "");
  if (!electronKey || !(modifiers.has("Ctrl") || modifiers.has("Alt") || modifiers.has("Meta") || FUNCTION_KEY.test(key))) return "";
  return [modifiers.has("Ctrl") && "Control", modifiers.has("Alt") && "Alt", modifiers.has("Shift") && "Shift", modifiers.has("Meta") && "Super", electronKey].filter(Boolean).join("+");
}

/** O gravador: a tecla com os modificadores apertados; Esc desiste, Backspace volta ao padrão. */
export function recorderStep(state: EveRecorderState, input: EveRecorderInput): EveRecorderResult {
  if (input.type === "keyup" || input.repeat || MODIFIER_CODES[input.code]) return { state, outcome: { type: "ignore" }, preventDefault: input.type === "keydown" };
  if (input.code === "Escape") return { state, outcome: { type: "cancel" }, preventDefault: true };
  if (input.code === "Backspace") return { state, outcome: { type: "clear" }, preventDefault: true };
  const accelerator = [input.ctrlKey && "Ctrl", input.altKey && "Alt", input.shiftKey && "Shift", input.metaKey && "Meta", input.code].filter(Boolean).join("+");
  return { state, outcome: { type: "commit", accelerator }, preventDefault: true };
}
