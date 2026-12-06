/**
 * As páginas de um addon (interface e a de fundo) guardam a configuração no localStorage da mesma origem. Quando uma
 * muda, a outra relê na hora: a pessoa mexe na interface e o vigia da página de fundo já segue o novo.
 */
export function onStorageChange(key: string, apply: (raw: string | null) => void): void {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (event) => {
    if (event.key === key) apply(event.newValue);
  });
}
