import clsx from "clsx";
import type { ReactNode } from "react";

/**
 * O conteúdo de um painel sobre o jogo. A moldura (título, arrastar, tamanho, opacidade, vidro) é do motor do
 * overlay: aqui fica só o que o addon mostra.
 */
export function PanelBody({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={clsx("flex flex-col gap-1 px-3 py-2 text-xs text-ink-200 select-none", className)}>
      {children}
    </section>
  );
}
