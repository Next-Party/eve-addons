/**
 * Copia o texto para a área de transferência. O app do NextParty só dá a permissão de escrita (`clipboard-write`) ao
 * site principal: na janela da interface do addon e no painel sobre o jogo, `navigator.clipboard` é recusado e o botão
 * "Copiar" não fazia nada. Aí vale o caminho antigo do navegador, o comando de copiar sobre um campo escondido, que
 * não passa por essa permissão (só precisa do clique da pessoa, que já houve).
 */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Recusado: tenta o caminho antigo abaixo.
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.append(field);
  field.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy refused");
  } finally {
    field.remove();
    focused?.focus();
  }
}
