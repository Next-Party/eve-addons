/* Cópia do componente do NextParty (components/ui/Input.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Mensagem de erro do campo; quando presente, marca o input como inválido. */
  error?: string;
  /** Texto de apoio exibido quando não há erro. */
  hint?: string;
  containerClassName?: string;
  /** Controle dentro do campo, à direita (ex.: mostrar a senha). */
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, containerClassName, className, id, trailing, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={clsx("flex flex-col gap-1.5", containerClassName)}>
      {label ? (
        <label htmlFor={inputId} className="text-xs font-bold text-ink-300">
          {label}
        </label>
      ) : null}

      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className={clsx(
            "h-11 w-full rounded-[10px] border bg-base-950 px-3.5 text-sm text-ink-100",
            "placeholder:text-ink-600 transition-colors",
            "disabled:cursor-not-allowed disabled:opacity-60",
            error ? "border-danger-500" : "border-line-strong hover:border-base-600",
            trailing ? "pr-11" : null,
            className,
          )}
          {...rest}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>
        ) : null}
      </div>

      {message ? (
        <p id={messageId} className={clsx("text-xs", error ? "text-danger-400" : "text-ink-500")}>
          {message}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
