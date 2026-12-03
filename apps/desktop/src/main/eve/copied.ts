export interface CopiedDeps {
  read(): Promise<string>;
  /** Um cliente do EVE está na frente. */
  playing(): boolean;
  send(text: string, auto: boolean): void;
}

/** O texto copiado dentro do jogo (ADR 0080). Fora dele, nada é lido: o que já estava copiado ao voltar não conta. */
export function watchCopied({ read, playing, send }: CopiedDeps): { press(): Promise<void>; tick(): Promise<void> } {
  /** Nulo: o jogo não estava na frente na volta anterior. */
  let last: string | null = null;
  return {
    async press() {
      const text = await read();
      last = text;
      send(text, false);
    },
    async tick() {
      if (!playing()) {
        last = null;
        return;
      }
      const text = await read();
      if (last !== null && text !== last) send(text, true);
      last = text;
    },
  };
}
