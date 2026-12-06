import eve from "./eve";
import { common, hotkeys, modules, overlay, ui } from "./shared";

/**
 * As frases do addon, por área, nas mesmas chaves do NextParty (`eve.layoutTitle`): o código que veio de lá
 * não muda. O tipo `MessageKey` só aceita as que existem em português.
 */
export const CATALOG = { common, eve, hotkeys, modules, overlay, ui } as const;

export type Namespace = keyof typeof CATALOG;

export type MessageKey = {
  [N in Namespace]: `${N}.${Extract<keyof (typeof CATALOG)[N]["pt-BR"], string>}`;
}[Namespace];
