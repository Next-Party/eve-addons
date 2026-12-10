import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { acceleratorKeys, DEFAULT_OVERLAY_SHORTCUTS, formatAccelerator, IDLE_RECORDER, type OverlayShortcut, recorderStep, toElectron, useOverlayShortcuts, useVoiceHotkeysStore } from "../host/hotkeys";
import { type MessageKey, useT } from "../i18n";
import { hasShortcutEditor } from "../lib/app-features";
import { KeyCaps } from "../ui/KeyCaps";
import { eveGameShortcut } from "../lib/eve-game-keys";

const NAMES: Record<OverlayShortcut, MessageKey> = { edit: "eve.keyEdit", hide: "eve.keyHide", clients: "eve.keyClients", scan: "eve.keyScan", report: "eve.keyReport", market: "eve.keyMarket", help: "eve.keyHelp", suspect: "eve.keySuspect", route: "eve.keyRoute" };

/** Os atalhos dos addons, guardados pelo host: clicar grava o próximo; Esc desiste e Backspace volta ao padrão. Trocar pede o app 1.0.11. */
export function OverlayShortcutRows({ ids }: { ids: readonly OverlayShortcut[] }) {
  const t = useT();
  const shortcuts = useOverlayShortcuts();
  const [recording, setRecording] = useState<OverlayShortcut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const step = useRef(IDLE_RECORDER);

  // Gravando, os atalhos de voz não disparam.
  const pauseVoice = useVoiceHotkeysStore((state) => state.setRecording);
  useEffect(() => {
    if (!recording) return;
    pauseVoice(true);
    return () => pauseVoice(false);
  }, [recording, pauseVoice]);

  function stop() {
    step.current = IDLE_RECORDER;
    setRecording(null);
  }

  function onKey(event: KeyboardEvent, id: OverlayShortcut) {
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
    const accelerator = outcome.type === "clear" ? DEFAULT_OVERLAY_SHORTCUTS[id] : outcome.accelerator;
    const taken = (Object.keys(NAMES) as OverlayShortcut[]).some((other) => other !== id && shortcuts[other] === accelerator);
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
    shortcuts.assign(id, accelerator);
    setError(null);
    stop();
  }

  return (
    <div className="flex flex-col gap-1">
      {ids.map((id) => (
        <div key={id} className="flex items-center gap-2 text-xs text-ink-300">
          <span className="min-w-0 flex-1">{t(NAMES[id])}</span>
          <button
            type="button"
            disabled={!hasShortcutEditor()}
            aria-pressed={recording === id}
            aria-label={`${t(NAMES[id])}: ${formatAccelerator(shortcuts[id])}`}
            onClick={() => {
              setError(null);
              step.current = IDLE_RECORDER;
              setRecording(recording === id ? null : id);
            }}
            onKeyDown={(event) => onKey(event, id)}
            onKeyUp={(event) => onKey(event, id)}
            onBlur={() => recording === id && stop()}
            className="flex min-h-8 items-center rounded-lg px-2 ring-1 ring-line ring-inset hover:ring-line-strong disabled:pointer-events-none aria-pressed:ring-2 aria-pressed:ring-accent-500"
          >
            {recording === id ? t("hotkeys.recorderWaiting") : <KeyCaps keys={acceleratorKeys(shortcuts[id])} />}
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
