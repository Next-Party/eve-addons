import { useEffect, useRef, useState } from "react";
import { addonPages, type PageTarget } from "../host/pages";

/** O que as páginas de um addon trocam: o tipo diz o que é, `value` leva o dado. */
export interface PageMessage {
  type: string;
  value?: unknown;
}

const isMessage = (data: unknown): data is PageMessage => typeof data === "object" && data !== null && typeof (data as PageMessage).type === "string";

/** Quem acabou de abrir pede o estado atual à página de fundo. */
const HELLO = "hello";

export function sendTo(to: PageTarget, message: PageMessage): void {
  addonPages().send(to, message);
}

/** Recebe as mensagens das outras páginas do addon enquanto o componente está na tela. */
export function useMessages(handler: (message: PageMessage) => void): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(
    () =>
      addonPages().on((data) => {
        if (isMessage(data)) latest.current(data);
      }),
    [],
  );
}

/**
 * Na página de fundo: manda `value` a quem mostra (painéis e interface) a cada mudança, e de novo a quem abrir depois
 * e pedir. `value` precisa ser estável entre desenhos (useMemo): cada referência nova é um envio.
 */
export function usePublish(type: string, value: unknown, to: readonly PageTarget[]): void {
  const latest = useRef({ value, to });
  useEffect(() => {
    latest.current = { value, to };
    for (const target of to) sendTo(target, { type, value });
    // `to` é uma lista fixa por página; mudar só o valor é o que manda de novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, value]);
  useMessages((message) => {
    if (message.type !== HELLO) return;
    for (const target of latest.current.to) sendTo(target, { type, value: latest.current.value });
  });
}

/** Num painel ou na interface: o último valor que a página de fundo publicou com esse tipo. */
export function useFromBackground<T>(type: string, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useMessages((message) => {
    if (message.type === type) setValue(message.value as T);
  });
  useEffect(() => sendTo("background", { type: HELLO }), []);
  return value;
}

/**
 * Publica `value` na chave para os outros addons do EVE a cada mudança (a chave precisa estar em `shares` do
 * manifesto). `value` precisa ser estável entre desenhos (useMemo).
 */
export function useShare(key: string, value: unknown): void {
  useEffect(() => addonPages().share(key, value), [key, value]);
}

/** O último valor que outro addon do EVE publicou na chave (precisa estar em `listens`), ou `initial`. */
export function useShared<T>(key: string, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => addonPages().onShared(key, (next) => setValue(next as T)), [key]);
  return value;
}
