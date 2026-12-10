/**
 * As páginas de um addon (interface, painéis e a de fundo) não se falam direto: quem leva o recado é o host, que
 * sabe onde cada uma está aberta (janela, painel do overlay, página escondida). Este é o contrato que o addon usa;
 * quem o cumpre é registrado por shared/host/connect.ts.
 */

/** Que página do addon é esta. */
export type PageRole = "interface" | "panel" | "background";

/** Para quem vai: a interface, a de fundo, todos os painéis ou o id de um painel. */
export type PageTarget = "interface" | "background" | "panels" | (string & {});

export interface AddonPages {
  readonly addon: string;
  readonly role: PageRole;
  /** O id do painel, quando a página é um painel. */
  readonly panel: string | null;
  /** A cópia da prévia do cartão de opções do overlay: o motor avisa no `init`, e o painel mostra o exemplo. */
  readonly preview: boolean;
  /** As opções do painel que a pessoa escolheu no cartão de opções do overlay (`settings` do manifesto). */
  options(): Readonly<Record<string, boolean | number | string | readonly string[]>>;
  /** Avisa quando a pessoa muda uma opção; devolve a função que desliga. */
  onOptions(handler: () => void): () => void;
  /**
   * Num painel que abre e fecha (pelo atalho): o motor põe o X no cabeçalho do card e chama `handler` no clique.
   * Devolve a função que desliga (o X some). Fora do overlay, nada.
   */
  onClose?(handler: () => void): () => void;
  send(to: PageTarget, data: unknown): void;
  /** Recebe o que as outras páginas do mesmo addon mandaram para esta; devolve a função que desliga. */
  on(handler: (data: unknown) => void): () => void;
  /** Publica na chave para os outros addons do EVE (a chave precisa estar em `shares` do manifesto). */
  share(key: string, value: unknown): void;
  /** Recebe o que outro addon do EVE publica na chave (precisa estar em `listens`); devolve a função que desliga. */
  onShared(key: string, handler: (value: unknown) => void): () => void;
}

let current: AddonPages | null = null;

export function setAddonPages(pages: AddonPages): void {
  current = pages;
}

export function addonPages(): AddonPages {
  if (!current) throw new Error("Página de addon sem host: abra pelo programa que hospeda os addons.");
  return current;
}

/** Quem recebe uma mensagem endereçada a `to`. */
export function isFor(to: PageTarget, page: Pick<AddonPages, "role" | "panel">): boolean {
  if (to === "interface" || to === "background") return page.role === to;
  if (to === "panels") return page.role === "panel";
  return page.role === "panel" && page.panel === to;
}

/**
 * A opção "Linhas" de um painel: limita a caixa às primeiras linhas e o resto rola, com a barra e as bordas do kit.
 * Sai daqui (e não direto do kit) porque o SDK do painel também traz a conexão com o host, que só o host usa.
 */
export { showRows } from "../../vendor/overlay-kit/src/painel.ts";
