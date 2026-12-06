/* Cópia do componente do NextParty (components/ui/dialog-layers.ts): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
/**
 * Camadas de diálogo abertas, da mais antiga para a mais nova. Só a do topo responde ao Esc e
 * prende o Tab: um diálogo aberto por cima das configurações fecha sozinho, sem fechar as
 * configurações junto.
 */
const stack: symbol[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export interface DialogLayer {
  isTop: () => boolean;
  release: () => void;
}

/** Quantas camadas estão abertas agora. Um popover guarda o número de quando abriu (lib/use-dismiss). */
export function dialogLayerDepth(): number {
  return stack.length;
}

/**
 * Avisa a cada camada que abre ou fecha (para `useSyncExternalStore` com {@link dialogLayerDepth}): quem
 * espera a tela livre — o aviso de versão nova dos Termos — abre só quando não há outro diálogo.
 */
export function subscribeDialogLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function pushDialogLayer(): DialogLayer {
  const id = Symbol("dialog-layer");
  stack.push(id);
  notify();
  return {
    isTop: () => stack[stack.length - 1] === id,
    release: () => {
      const index = stack.indexOf(id);
      if (index < 0) return;
      stack.splice(index, 1);
      notify();
    },
  };
}

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Mantém o Tab dentro de `container`, dando a volta nas pontas. */
export function trapTab(event: KeyboardEvent, container: HTMLElement): void {
  const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  );
  if (items.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  } else if (!container.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Trava a rolagem da página enquanto houver alguma camada aberta. Contada: a primeira guarda o
 * valor original e a última a sair o devolve — em qualquer ordem. Quando um popup e um diálogo por
 * cima dele saem no mesmo commit, o React desmonta do pai para o filho, e cada camada devolvendo "o
 * valor de antes dela" deixava a página presa em overflow:hidden.
 */
let scrollLocks = 0;
let originalOverflow = "";

export function lockScroll(): () => void {
  if (scrollLocks === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLocks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLocks -= 1;
    if (scrollLocks === 0) document.body.style.overflow = originalOverflow;
  };
}
