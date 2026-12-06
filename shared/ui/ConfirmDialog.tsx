/* Cópia do componente do NextParty (components/ui/ConfirmDialog.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import { useEffect, useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { confirmationMatches } from "./confirm";
import { useT } from "../i18n";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** O que acontece ao confirmar, dito antes do clique. */
  description: ReactNode;
  confirmLabel: string;
  /**
   * Texto do botão de desistir. "Cancelar" por padrão; troque quando a própria ação é cancelar
   * algo ("Cancelar evento"), senão os dois botões dizem "cancelar".
   */
  cancelLabel?: string;
  tone?: "danger" | "primary";
  /** Texto que a pessoa precisa digitar para liberar a confirmação (ex.: o nome da comunidade). */
  requireText?: string;
  /** Explicação curta acima do campo de digitação. */
  requireTextLabel?: string;
  /** Ação em andamento: trava os botões e mostra o indicador. */
  pending?: boolean;
  /** Recusa do servidor, mostrada dentro do diálogo sem fechá-lo. */
  error?: string | null;
  /** Motivo de não poder confirmar agora; o botão fica desabilitado e o motivo aparece. */
  blockedReason?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmação de ação destrutiva ou importante. Substitui o `window.confirm`, que não segue o
 * visual do app, não explica consequências e trava a página inteira.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  requireText,
  requireTextLabel,
  pending = false,
  error = null,
  blockedReason = null,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const t = useT();
  const inputId = useId();
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (open) setTyped("");
  }, [open]);

  const allowed = confirmationMatches(requireText, typed) && !blockedReason;

  return (
    <Modal
      open={open}
      title={title}
      onClose={pending ? () => undefined : onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={pending}
            disabled={!allowed}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (allowed && !pending) onConfirm();
        }}
      >
        <div className="text-ink-300">{description}</div>

        {requireText ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={inputId} className="text-xs text-ink-500">
              {requireTextLabel ?? t("ui.confirmTypeToConfirm")}{" "}
              <strong className="font-semibold text-ink-100">{requireText}</strong>
            </label>
            <input
              id={inputId}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              data-autofocus
              autoComplete="off"
              spellCheck={false}
              className="rounded-lg border border-base-700 bg-base-950 px-3 py-2 text-sm text-ink-100 outline-none focus:border-brand-500"
            />
          </div>
        ) : null}

        {blockedReason ? (
          <p role="status" className="rounded-md border border-accent-500/40 bg-accent-500/10 px-3 py-2 text-xs text-accent-300">
            {blockedReason}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-danger-400">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

export default ConfirmDialog;
