/* Cópia do componente do NextParty (components/ui/Switch.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";

export type SwitchSize = "sm" | "md";

/**
 * Deslocamento da bolinha ao ligar, por tamanho: largura da trilha menos a bolinha e o respiro
 * (`p-0.5` dos dois lados). md: 44 − 20 − 4 = 20 px; sm: 36 − 16 − 4 = 16 px.
 */
const SIZES: Record<SwitchSize, { track: string; knob: string; on: string }> = {
  md: { track: "h-6 w-11", knob: "size-5", on: "translate-x-5" },
  sm: { track: "h-5 w-9", knob: "size-4", on: "translate-x-4" },
};

/**
 * Interruptor de liga/desliga do app inteiro (`role="switch"`). O rótulo é o nome acessível; quem
 * mostra o texto ao lado usa `ToggleRow` ou esconde o texto visível dos leitores de tela.
 *
 * A bolinha é filha de uma trilha em flex: começa sempre na borda esquerda e anda só o que cabe.
 * A versão anterior a posicionava com `absolute` sem ponto de partida, e ela saía da trilha.
 * Cores por token (âmbar ligado), para as skins de comunidade alcançarem.
 */
export function Switch({
  checked,
  disabled,
  label,
  onChange,
  size = "md",
  describedBy,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
  size?: SwitchSize;
  /** Id do texto que explica a opção (descrição, motivo de estar desligado). */
  describedBy?: string;
  className?: string;
}) {
  const dimensions = SIZES[size];

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        "inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        dimensions.track,
        checked ? "bg-accent-500 hover:bg-accent-400" : "bg-base-600 hover:bg-base-500",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "block rounded-full shadow-sm transition-transform motion-reduce:transition-none",
          dimensions.knob,
          checked ? clsx(dimensions.on, "bg-on-accent") : "translate-x-0 bg-ink-100",
        )}
      />
    </button>
  );
}

export default Switch;
