import { t } from "../i18n";
import { api, ApiError } from "./api";
import { hostLocale } from "./page";
import { addonPages } from "./pages";

/*
  O serviço dos addons do EVE (server/), na mesma origem das páginas: cada página fala direto com ele, sem passar pela
  API de quem hospeda. Dela, só vem o token curto que diz quem é a pessoa. Se o serviço cair, cai só isto.
*/

const TIMEOUT_MS = 10_000;
/** Renova antes de vencer. */
const MARGIN_MS = 45_000;
/** Quem hospeda ainda não usa o serviço: pergunta de novo daqui a pouco. */
const LEGACY_MS = 5 * 60_000;
/** Um token recusado só é trocado se já tem este tempo: com o serviço mal configurado, não insiste com quem hospeda. */
const RENEW_AFTER_MS = 60_000;

interface Token {
  value: string;
  issuedAt: number;
  until: number;
}

let token: Token | null = null;
let legacyUntil = 0;
let pending: Promise<Token | null> | null = null;

/** Nulo: quem hospeda não conhece o serviço, e valem as rotas antigas dele. */
function currentToken(): Promise<Token | null> {
  const now = Date.now();
  if (token && now < token.until) return Promise.resolve(token);
  if (now < legacyUntil) return Promise.resolve(null);
  pending ??= askToken().finally(() => (pending = null));
  return pending;
}

async function askToken(): Promise<Token | null> {
  const issuedAt = Date.now();
  try {
    const answer = await api.post<{ token: string; expiresIn: number } | undefined>("/api/v1/me/eve/token", { addon: addonPages().addon });
    if (answer?.token) return (token = { value: answer.token, issuedAt, until: issuedAt + answer.expiresIn * 1000 - MARGIN_MS });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
  legacyUntil = issuedAt + LEGACY_MS;
  return null;
}

const down = () => new ApiError(503, "eve_service_down", t("eve.serviceDown"));

/** A resposta do serviço; sem ele (rede, prazo, página de erro do proxy), sempre o mesmo erro. */
async function ask(path: string, bearer: string): Promise<{ status: number; body: unknown }> {
  try {
    const response = await fetch(`/api/v1/${path}`, {
      headers: { Authorization: `Bearer ${bearer}`, "Accept-Language": hostLocale() },
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: response.status, body: await response.json() };
  } catch {
    throw down();
  }
}

/** Uma leitura do serviço. O erro sai como `ApiError`, com o texto pronto para mostrar. */
export async function readService<T>(path: string): Promise<T> {
  let access = await currentToken();
  if (!access) return api.get<T>(`/api/v1/me/eve/${path}`);
  let answer = await ask(path, access.value);
  if (answer.status === 401 && Date.now() - access.issuedAt > RENEW_AFTER_MS) {
    if (token === access) token = null;
    access = await currentToken();
    if (!access) return api.get<T>(`/api/v1/me/eve/${path}`);
    answer = await ask(path, access.value);
  }
  if (answer.status === 200) return answer.body as T;
  const { code, message } = (answer.body ?? {}) as { code?: unknown; message?: unknown };
  if (typeof code !== "string" || typeof message !== "string") throw down();
  throw new ApiError(answer.status, code, message);
}
