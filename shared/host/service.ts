import { t } from "../i18n";
import { api, ApiError } from "./api";
import { hostLocale } from "./page";
import { addonPages } from "./pages";

/*
  O serviço dos addons do EVE (server/), na mesma origem das páginas: cada página fala direto com ele, sem passar pela
  API de quem hospeda. Dela, só vem o token curto que diz quem é a pessoa. Se o serviço cair, cai só isto.
*/

const TIMEOUT_MS = 10_000;
const EVE_TIMEOUT_MS = 35_000;
/** Renova antes de vencer. */
const MARGIN_MS = 45_000;
/** Quem hospeda ainda não usa o serviço: pergunta de novo daqui a pouco. */
const LEGACY_MS = 5 * 60_000;
/** Um token recusado só é trocado se já tem este tempo: com o serviço mal configurado, não insiste com quem hospeda. */
const RENEW_AFTER_MS = 60_000;

type Method = "get" | "post" | "put" | "patch" | "delete";

interface Token {
  value: string;
  issuedAt: number;
  until: number;
  /** O serviço também guarda os dados (builds, marcas, mapa, redes); senão, eles seguem em quem hospeda. */
  data: boolean;
}

/** Por sala ("" sem sala): o do mapa de wormholes diz também o que a pessoa pode naquela sala. */
const tokens = new Map<string, Token>();
const pending = new Map<string, Promise<Token | null>>();
let legacyUntil = 0;

/** Nulo: quem hospeda não conhece o serviço, e valem as rotas antigas dele. */
function currentToken(channel = ""): Promise<Token | null> {
  const now = Date.now();
  const token = tokens.get(channel);
  if (token && now < token.until) return Promise.resolve(token);
  if (now < legacyUntil) return Promise.resolve(null);
  let asking = pending.get(channel);
  if (!asking) {
    asking = askToken(channel).finally(() => pending.delete(channel));
    pending.set(channel, asking);
  }
  return asking;
}

async function askToken(channel: string): Promise<Token | null> {
  const issuedAt = Date.now();
  try {
    const request = { addon: addonPages().addon, ...(channel ? { channel } : {}) };
    const answer = await api.post<{ token: string; expiresIn: number; data?: boolean } | undefined>("/api/v1/me/eve/token", request);
    if (answer?.token) {
      const token = { value: answer.token, issuedAt, until: issuedAt + answer.expiresIn * 1000 - MARGIN_MS, data: answer.data === true };
      tokens.set(channel, token);
      return token;
    }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
  legacyUntil = issuedAt + LEGACY_MS;
  return null;
}

/** Recusado: vale pedir outro? Só se este já tem algum tempo. */
function renewable(token: Token, channel = ""): boolean {
  if (Date.now() - token.issuedAt <= RENEW_AFTER_MS) return false;
  if (tokens.get(channel) === token) tokens.delete(channel);
  return true;
}

const down = () => new ApiError(503, "eve_service_down", t("eve.serviceDown"));

interface Ask {
  method?: Method;
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** A resposta do serviço; sem ele (rede, prazo, página de erro do proxy), sempre o mesmo erro. */
async function ask(path: string, bearer: string, { method = "get", body, timeoutMs = TIMEOUT_MS, signal }: Ask): Promise<{ status: number; body: unknown }> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(`/api/v1/${path}`, {
      method: method.toUpperCase(),
      headers: { Authorization: `Bearer ${bearer}`, "Accept-Language": hostLocale(), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: "omit",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    return { status: response.status, body: response.status === 204 ? undefined : await response.json() };
  } catch {
    throw down();
  }
}

/** O mesmo pedido em quem hospeda, enquanto o serviço não é dono do assunto. */
function askHost<T>(path: string, method: Method, body: unknown): Promise<T> {
  const full = `/api/v1/me/eve/${path}`;
  if (method === "get") return api.get<T>(full);
  if (method === "delete") return api.delete<T>(full);
  return body === undefined ? api[method]<T>(full) : api[method]<T>(full, body);
}

async function send<T>(path: string, options: Ask & { channel?: string; needsData?: boolean }): Promise<T> {
  const { channel, needsData = false, method = "get", body } = options;
  const usable = (token: Token | null): token is Token => token !== null && (token.data || !needsData);
  let access = await currentToken(channel);
  if (!usable(access)) return askHost<T>(path, method, body);
  let answer = await ask(path, access.value, options);
  // Recusado antes de fazer qualquer coisa: repetir uma gravação aqui não grava duas vezes.
  if (answer.status === 401 && renewable(access, channel)) {
    access = await currentToken(channel);
    if (!usable(access)) return askHost<T>(path, method, body);
    answer = await ask(path, access.value, options);
  }
  if (answer.status === 200 || answer.status === 204) return answer.body as T;
  const { code, message } = (answer.body ?? {}) as { code?: unknown; message?: unknown };
  if (typeof code !== "string" || typeof message !== "string") throw down();
  throw new ApiError(answer.status, code, message);
}

/** Uma leitura do serviço. O erro sai como `ApiError`, com o texto pronto para mostrar. */
export const readService = <T>(path: string): Promise<T> => send<T>(path, {});

/** O que o serviço pergunta à CCP na hora: demora mais que o resto. */
export const askEve = <T>(path: string, body?: unknown): Promise<T> => send<T>(path, { method: body === undefined ? "get" : "post", body, timeoutMs: EVE_TIMEOUT_MS });

/** Os dados que as pessoas guardam. `channel`: a sala do mapa de wormholes. */
export const eveData = <T>(method: Method, path: string, body?: unknown, channel?: string): Promise<T> => send<T>(path, { method, body, channel, needsData: true });

// ------------------------------------------------------------------ tempo real

const FIRST_RETRY_MS = 5_000;
const LAST_RETRY_MS = 60_000;
/** Páginas demais da pessoa esperando ao mesmo tempo. */
const BUSY_MS = 30_000;
/** Ainda sem o serviço, ou um serviço que ainda não tem avisos. */
const ABSENT_MS = 5 * 60_000;
/** O serviço segura cada pedido por até 25 s. */
const EVENTS_TIMEOUT_MS = 40_000;

interface EventPage {
  next: number;
  events: { name: string; payload: unknown }[];
}

const handlers = new Map<string, Set<(payload: unknown) => void>>();
let listening: AbortController | null = null;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });

/** Um pedido atrás do outro, cada um à espera do próximo aviso. Fora do ar, tenta cada vez mais devagar. */
async function listen(signal: AbortSignal): Promise<void> {
  let after: number | null = null;
  let retry = FIRST_RETRY_MS;
  while (!signal.aborted) {
    let wait = 0;
    try {
      const access = await currentToken();
      if (signal.aborted) return;
      if (!access) wait = ABSENT_MS;
      else {
        const { status, body } = await ask(after === null ? "events" : `events?after=${after}`, access.value, { timeoutMs: EVENTS_TIMEOUT_MS, signal });
        if (signal.aborted) return;
        if (status === 200) {
          const page = body as EventPage;
          after = page.next;
          retry = FIRST_RETRY_MS;
          for (const { name, payload } of page.events) for (const handler of [...(handlers.get(name) ?? [])]) handler(payload);
        } else if (status === 429) wait = BUSY_MS;
        else if (status === 404) wait = ABSENT_MS;
        else if (status !== 401 || !renewable(access)) throw down();
      }
    } catch {
      wait = retry;
      retry = Math.min(retry * 2, LAST_RETRY_MS);
    }
    if (wait > 0) await pause(wait, signal);
  }
}

/** Ouve um aviso do serviço; devolve a função que para. Sem ninguém ouvindo, nenhum pedido sai. */
export function onServiceEvent(name: string, handler: (payload: unknown) => void): () => void {
  const mine = handlers.get(name) ?? new Set();
  handlers.set(name, mine.add(handler));
  if (!listening) {
    listening = new AbortController();
    void listen(listening.signal);
  }
  return () => {
    mine.delete(handler);
    if ([...handlers.values()].some(({ size }) => size > 0)) return;
    listening?.abort();
    listening = null;
  };
}
