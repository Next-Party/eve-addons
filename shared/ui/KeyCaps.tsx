/* Cópia do componente do NextParty (components/ui/KeyCaps.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";

/**
 * Um atalho desenhado tecla a tecla, cada uma no seu chip ([Ctrl] [Shift] [M]). Decorativo: quem
 * usa põe o nome por extenso ao lado para o leitor de tela (`formatAccelerator`).
 */
export function KeyCaps({ keys, active = false, className }: { keys: readonly string[]; active?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={clsx("inline-flex items-center gap-1", className)}>
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className={clsx(
            "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-semibold whitespace-nowrap",
            active
              ? "bg-accent-500 text-on-accent shadow-[inset_0_-2px_0_var(--color-accent-600)]"
              : "bg-base-700 text-ink-200 shadow-[inset_0_-2px_0_var(--color-base-500)]",
          )}
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

export default KeyCaps;
