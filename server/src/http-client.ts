/** Quem somos para a CCP, o zKillboard e o EVE-Scout: eles pedem contato no User-Agent. */
const USER_AGENT = "eve-addons-api/1.0 (+https://github.com/Next-Party/eve-addons; social@nextpartyapp.com)";

const TIMEOUT_MS = 10_000;

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Um pedido a um servidor de fora, sempre com prazo (o corpo também conta). */
export function request(fetcher: Fetch, url: string, { timeoutMs = TIMEOUT_MS, headers, ...init }: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}): Promise<Response> {
  return fetcher(url, { ...init, headers: { ...headers, "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(timeoutMs) });
}

/** O corpo aos pedaços, com teto: uma resposta enorme vira erro em vez de encher a memória. */
export async function* textChunks(response: Response, maxBytes: number): AsyncGenerator<string> {
  if (!response.body) return;
  const decoder = new TextDecoder();
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error(`resposta de ${response.url} passou de ${maxBytes} bytes`);
    yield decoder.decode(chunk, { stream: true });
  }
}

export async function readJson(response: Response, maxBytes: number): Promise<unknown> {
  let text = "";
  for await (const chunk of textChunks(response, maxBytes)) text += chunk;
  return JSON.parse(text) as unknown;
}
