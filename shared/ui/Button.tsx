/* Cópia do componente do NextParty (components/ui/Button.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "brand" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Mostra o indicador e bloqueia novos cliques enquanto a ação está em andamento. */
  loading?: boolean;
}

/*
  O principal é âmbar com o canto chanfrado (a ação da tela); "brand" é o índigo-violeta, para ações
  de seleção e destaque que não disputam com o principal.
*/
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "clip-notch bg-accent-500 font-display font-bold tracking-wide text-on-accent hover:bg-accent-400 active:bg-accent-600",
  brand: "rounded-[10px] font-semibold bg-brand-500 text-ink-100 hover:bg-brand-400 active:bg-brand-600",
  secondary: "rounded-[10px] font-semibold bg-base-700 text-ink-100 hover:bg-base-600 active:bg-base-800",
  outline: "rounded-[10px] font-semibold bg-transparent text-ink-200 ring-1 ring-line-strong ring-inset hover:bg-base-800 hover:text-ink-100",
  ghost: "rounded-[10px] font-semibold bg-transparent text-ink-300 hover:bg-base-800 hover:text-ink-100",
  danger: "rounded-[10px] font-semibold bg-danger-500 text-ink-100 hover:bg-danger-400",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-12 gap-2 px-6 text-base",
  /** Quadrado de 48 px só com ícone (barra de controles da sala); o nome vai no aria-label. */
  icon: "size-12 p-0",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading = false, disabled, className, children, type, ...rest },
  ref,
) {
  const blocked = disabled === true || loading;

  return (
    <button
      ref={ref}
      // Sem type explícito o navegador assume "submit" e envia o formulário ao redor.
      type={type ?? "button"}
      disabled={blocked}
      aria-busy={loading || undefined}
      className={clsx(
        "inline-flex items-center justify-center whitespace-nowrap transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={size === "sm" ? 14 : 16} /> : null}
      {children}
    </button>
  );
});

export default Button;
