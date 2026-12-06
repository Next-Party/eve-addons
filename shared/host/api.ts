import { eveHost } from "./index";

/** O erro de um pedido que o servidor recusou. Quem hospeda converte o seu para este, e o `instanceof` do addon funciona. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Pedidos à API de quem hospeda, com a sessão dele. */
export const api = {
  get: <T>(path: string) => eveHost().api.get<T>(path),
  post: <T>(path: string, body?: unknown) => eveHost().api.post<T>(path, body),
  put: <T>(path: string, body?: unknown) => eveHost().api.put<T>(path, body),
  patch: <T>(path: string, body?: unknown) => eveHost().api.patch<T>(path, body),
  delete: <T>(path: string) => eveHost().api.delete<T>(path),
};
