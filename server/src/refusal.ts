import type { MessageCode } from "./messages.ts";

/** Uma recusa que a pessoa entende: vira o status, o código e a frase no idioma dela. */
export class Refusal extends Error {
  readonly status: number;
  readonly code: MessageCode;

  constructor(status: number, code: MessageCode) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
