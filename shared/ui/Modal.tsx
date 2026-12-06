/* Cópia do componente do NextParty (components/ui/Modal.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "../i18n";
import { lockScroll, pushDialogLayer, trapTab } from "./dialog-layers";

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Área de ações no rodapé do painel. */
  footer?: ReactNode;
  /** Largura máxima do painel; o padrão serve para formulários curtos. */
  className?: string;
  /**
   * Sem a moldura padrão (título, fechar, rodapé): `children` desenha o painel inteiro, e `className`
   * é tudo o que o painel leva. O título vira o nome acessível do diálogo.
   */
  bare?: boolean;
}

export function Modal({ open, title, onClose, children, footer, className, bare = false }: ModalProps) {
  const t = useT();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // O pai costuma passar `onClose` novo a cada render. Guardá-lo num ref deixa o efeito de abertura
  // depender só de `open`: antes, cada render do pai reexecutava o efeito e puxava o foco de volta
  // para o painel — quem digitava num campo do diálogo perdia as teclas.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    // Só a camada de cima (este modal, as configurações, outro modal) responde ao Esc e ao Tab.
    const layer = pushDialogLayer();
    const isTop = layer.isTop;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Campos que devem começar focados usam `data-autofocus`, e não `autoFocus`: o autoFocus do React
    // foca no commit, antes deste efeito, e `returnTo` viraria o próprio campo — que some ao fechar.
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      (panel.querySelector<HTMLElement>("[data-autofocus]") ?? panel).focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop()) return;

      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      // Tab fica dentro do painel: sair dele deixaria o foco atrás do fundo escurecido.
      if (event.key === "Tab" && panel) trapTab(event, panel);
    };

    document.addEventListener("keydown", onKeyDown);

    // O fundo não deve rolar atrás do painel.
    const unlockScroll = lockScroll();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlockScroll();
      layer.release();
      // Fechou: o foco volta para quem abriu, se ele ainda existe e o foco não foi para outro lugar.
      const focusLeftBehind = !document.activeElement || document.activeElement === document.body || panel?.contains(document.activeElement);
      if (returnTo?.isConnected && focusLeftBehind) returnTo.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={clsx(
        "fixed inset-0 z-50 flex items-center justify-center bg-canvas/70 p-4 backdrop-blur-sm",
        // No celular o diálogo é a tela inteira, na parte visível da janela (o teclado a encolhe;
        // lib/visual-viewport, ADR 0043). O de painel próprio (`bare`) segue como ele se desenha.
        !bare && "max-md:top-[var(--app-vv-top,0px)] max-md:bottom-[var(--app-vv-bottom,0px)] max-md:items-stretch max-md:p-0",
      )}
      // Clique fora fecha; o clique dentro do painel não sobe até aqui.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      {bare ? (
        <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={{ outline: "none" }} className={className}>
          {children}
        </div>
      ) : (
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={clsx(
            "flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[18px] border border-line-strong bg-base-900 shadow-[var(--ui-shadow)] outline-none",
            // Largura padrão só quando quem usa não escolheu outra: duas max-w brigariam pela ordem do CSS.
            className?.includes("max-w-") ? null : "max-w-md",
            className,
            // No celular, a tela inteira: o corpo rola e as ações ficam no pé.
            "max-md:h-full max-md:max-h-none max-md:max-w-none max-md:rounded-none max-md:border-0",
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-3 max-md:items-center max-md:px-4 max-md:pt-2 max-md:pb-2">
            <h2 id={titleId} className="font-display text-xl font-bold text-ink-100">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => onCloseRef.current()}
              aria-label={t("common.close")}
              className="-mr-1 rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-base-800 hover:text-ink-100 max-md:-mr-2.5 max-md:flex max-md:size-11 max-md:shrink-0 max-md:items-center max-md:justify-center max-md:p-0"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="m6 6 12 12M18 6 6 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          <div className="min-h-0 overflow-y-auto px-6 pt-1 pb-5 text-sm text-ink-300 max-md:flex-1 max-md:overscroll-contain max-md:px-4">{children}</div>

          {footer ? (
            <div className="flex shrink-0 justify-end gap-2 bg-base-950 px-6 py-4 max-md:px-4">{footer}</div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default Modal;
