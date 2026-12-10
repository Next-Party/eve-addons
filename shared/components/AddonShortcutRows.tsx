import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { shortcutLabel } from "../../vendor/overlay-kit/src/atalhos.ts";
import { acceleratorKeys, formatAccelerator, IDLE_RECORDER, recorderStep, toElectron, useAddonShortcuts, useOverlayShortcuts, useVoiceHotkeysStore } from "../host/hotkeys";
import { useLocale, useT } from "../i18n";
import { addonShortcutKey, canAssignAddonShortcut, shortcutTaken, useDeclaredShortcuts } from "../lib/addon-shortcuts";
import { hasShortcutEditor } from "../lib/app-features";
import { KeyCaps } from "../ui/KeyCaps";
import { eveGameShortcut } from "../lib/eve-game-keys";

/**
 * Os atalhos que o manifesto deste addon declara (`shortcuts`), com o nome no idioma da pessoa e a tecla guardada por
 * quem hospeda: clicar grava a próxima; Esc desiste e Backspace volta à padrão. Um atalho novo no manifesto aparece
 * aqui sem mudar a tela. `ids` filtra e ordena (um atalho que o app instalado ainda não tem fica de fora).
 */
export function AddonShortcutRows({ ids }: { ids?: readonly string[] }) {
  const t = useT();
  const locale = useLocale();
  const declared = useDeclaredShortcuts();
  const own = useAddonShortcuts((state) => state);
  const legacy = useOverlayShortcuts();
  const [recording, setRecording] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const step = useRef(IDLE_RECORDER);

  // Gravando, os atalhos de voz não disparam.
  const pauseVoice = useVoiceHotkeysStore((state) => state.setRecording);
  useEffect(() => {
    if (!recording) return;
    pauseVoice(true);
    return () => pauseVoice(false);
  }, [recording, pauseVoice]);

  const rows = (ids ? ids.flatMap((id) => declared.filter((shortcut) => shortcut.id === id)) : declared).map((shortcut) => ({
    shortcut,
    label: shortcutLabel(shortcut.label, locale),
    key: addonShortcutKey(shortcut, own, legacy),
  }));
  // Todos os do addon, mesmo os filtrados: a tecla de um escondido também está ocupada.
  const keys = Object.fromEntries(declared.map((shortcut) => [shortcut.id, addonShortcutKey(shortcut, own, legacy)]));

  function stop() {
    step.current = IDLE_RECORDER;
    setRecording(null);
  }

  function onKey(event: KeyboardEvent, id: string, fallback: string) {
    if (recording !== id) return;
    const { code, ctrlKey, altKey, shiftKey, metaKey, repeat } = event;
    const type = event.type === "keyup" ? "keyup" : "keydown";
    const result = recorderStep(step.current, { type, code, ctrlKey, altKey, shiftKey, metaKey, repeat });
    step.current = result.state;
    if (result.preventDefault) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
    }
    const { outcome } = result;
    if (outcome.type === "cancel") stop();
    if (outcome.type === "reserved") setError(outcome.reason);
    if (outcome.type !== "commit" && outcome.type !== "clear") return;
    const accelerator = outcome.type === "clear" ? (own.defaults[id] ?? fallback) : outcome.accelerator;
    const taken = shortcutTaken(id, accelerator, keys, legacy);
    // A tecla escolhida não pode ser um atalho padrão do EVE: o jogo também reagiria.
    const game = outcome.type === "commit" ? eveGameShortcut(accelerator) : null;
    if (game) {
      setError(t("eve.keyGame", { action: game }));
      return;
    }
    // Continua gravando: dá para apertar outra tecla na hora.
    if (taken || !toElectron(accelerator)) {
      setError(t(taken ? "eve.keyTaken" : "eve.keyInvalid"));
      return;
    }
    // O host novo guarda pelo id do manifesto; o antigo só tem a lista fixa (e lá o id é o mesmo).
    if (own.supported) own.assign(id, accelerator);
    else legacy.assign(id as Parameters<typeof legacy.assign>[0], accelerator);
    setError(null);
    stop();
  }

  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {rows.map(({ shortcut, label, key }) => (
        <div key={shortcut.id} className="flex items-center gap-2 text-xs text-ink-300">
          <span className="min-w-0 flex-1">{label}</span>
          <button
            type="button"
            disabled={!hasShortcutEditor() || !canAssignAddonShortcut(shortcut.id, own.supported)}
            aria-pressed={recording === shortcut.id}
            aria-label={`${label}: ${formatAccelerator(key)}`}
            onClick={() => {
              setError(null);
              step.current = IDLE_RECORDER;
              setRecording(recording === shortcut.id ? null : shortcut.id);
            }}
            onKeyDown={(event) => onKey(event, shortcut.id, shortcut.default)}
            onKeyUp={(event) => onKey(event, shortcut.id, shortcut.default)}
            onBlur={() => recording === shortcut.id && stop()}
            className="flex min-h-8 items-center rounded-lg px-2 ring-1 ring-line ring-inset hover:ring-line-strong disabled:pointer-events-none aria-pressed:ring-2 aria-pressed:ring-accent-500"
          >
            {recording === shortcut.id ? t("hotkeys.recorderWaiting") : <KeyCaps keys={acceleratorKeys(key)} />}
          </button>
        </div>
      ))}
      {error ? (
        <p role="alert" className="text-xs text-danger-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
