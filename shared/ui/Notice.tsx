/* Cópia do componente do NextParty (components/ui/Notice.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import type { ReactNode } from "react";

export type NoticeTone = "info" | "warning" | "error";

/**
 * Aviso em linha. Erro é anunciado na hora (`role="alert"`); informação e alerta entram na fila
 * do leitor de tela (`role="status"`).
 */
export function Notice({ tone = "info", children }: { tone?: NoticeTone; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={clsx(
        "rounded-md border px-3 py-2 text-xs",
        tone === "info" && "border-base-700 bg-base-900 text-ink-400",
        tone === "warning" && "border-warning-400/40 bg-warning-400/10 text-warning-400",
        tone === "error" && "border-danger-500/40 bg-danger-500/10 text-danger-400",
      )}
    >
      {children}
    </p>
  );
}

export default Notice;
