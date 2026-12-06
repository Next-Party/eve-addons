import { eveHost, type EveLocale } from "./index";

/** O idioma de quem hospeda: o hook redesenha quando ele muda; a função serve fora do React. */
export const useHostLocale = (): EveLocale => eveHost().useLocale();
export const hostLocale = (): EveLocale => eveHost().locale();

/** A página está fora da vista (aba escondida, janela minimizada): os relógios param. */
export const usePageHidden = (): boolean => eveHost().usePageHidden();
