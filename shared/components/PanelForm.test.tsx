import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { PanelForm } from "./PanelForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(onSubmit: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <PanelForm onSubmit={onSubmit}>
        <input name="system" required />
        <button type="button">Cancel</button>
        <button type="submit">Watch</button>
      </PanelForm>,
    ),
  );
  return { input: host.querySelector("input")!, buttons: host.querySelectorAll("button") };
}

it("o botão de envio chama onSubmit sem o submit do navegador (o sandbox do painel o barra)", () => {
  const onSubmit = vi.fn();
  const { input, buttons } = mount(onSubmit);
  const submitted = vi.fn((event: Event) => event.preventDefault());
  input.form!.addEventListener("submit", submitted);
  act(() => buttons[1]!.click());
  // Faltando o campo obrigatório, nada vai.
  expect(onSubmit).not.toHaveBeenCalled();
  input.value = "Jita";
  act(() => buttons[1]!.click());
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(submitted).not.toHaveBeenCalled();
  act(() => buttons[0]!.click());
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it("Enter num campo envia", () => {
  const onSubmit = vi.fn();
  const { input } = mount(onSubmit);
  input.value = "Jita";
  act(() => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});
