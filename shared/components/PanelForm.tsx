import type { FormHTMLAttributes, KeyboardEvent, MouseEvent, Ref } from "react";

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & {
  ref?: Ref<HTMLFormElement>;
  onSubmit: () => void;
};

/** Validou (os `required` do formulário)? Se não, o navegador mostra o que falta e nada é enviado. */
function trySubmit(form: HTMLFormElement, onSubmit: () => void): void {
  if (form.checkValidity()) onSubmit();
  else form.reportValidity();
}

/**
 * Um formulário que funciona dentro do painel sobre o jogo. O motor do overlay põe o painel num iframe com sandbox sem
 * `allow-forms`, e aí o navegador nem dispara o `submit`: o botão "Vigiar" ou "Guardar" não fazia nada, e só o
 * "Cancelar" (um botão comum) respondia. Aqui o clique no botão de envio e o Enter num campo chamam `onSubmit` direto,
 * depois de validar. Fora do sandbox (a interface, o desenvolvimento) o `submit` normal também chega aqui.
 */
export function PanelForm({ onSubmit, onKeyDown, onClickCapture, children, ...props }: Props) {
  function onClick(event: MouseEvent<HTMLFormElement>) {
    onClickCapture?.(event);
    const button = (event.target as Element).closest("button");
    if (!button || button.type !== "submit" || button.disabled || button.form !== event.currentTarget) return;
    // Cancelar o clique cancela o envio do navegador (que o sandbox barraria de qualquer jeito).
    event.preventDefault();
    trySubmit(event.currentTarget, onSubmit);
  }

  function onKey(event: KeyboardEvent<HTMLFormElement>) {
    onKeyDown?.(event);
    // O autocompletar dos sistemas usa o Enter para escolher a sugestão: aí ele já marcou o evento.
    if (event.defaultPrevented || event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    trySubmit(event.currentTarget, onSubmit);
  }

  return (
    <form
      {...props}
      onClickCapture={onClick}
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
