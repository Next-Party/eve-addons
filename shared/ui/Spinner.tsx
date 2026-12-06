/* Cópia do componente do NextParty (components/ui/Spinner.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";

export interface SpinnerProps {
  /** Lado do quadrado, em pixels. */
  size?: number;
  className?: string;
  /** Texto para leitores de tela; omitir quando o contexto ao redor já explica a espera. */
  label?: string;
}

export function Spinner({ size = 16, className, label }: SpinnerProps) {
  return (
    <span className={clsx("inline-flex items-center justify-center", className)}>
      <svg
        className="animate-spin"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

export default Spinner;
