/* Cópia do envelope dos addons de lib/addons.ts do NextParty (ADR 0082): o hub recusa acima do teto. */

/** Teto do `data` serializado de um envio (o mesmo do hub). */
export const ADDON_PAYLOAD_MAX = 16_384;

/**
 * O `data` de um envio em JSON para o hub; nulo se não serializa ou passa do teto. O teto vale para o que
 * viaja: o hub serializa o texto de novo (aspa vira `\"`, acento ocupa mais de um byte), e uma mensagem acima
 * dos 32 KB do SignalR derrubaria a conexão inteira, com a voz junto.
 */
export function encodeAddonPayload(data: unknown): string | null {
  let payload: string | undefined;
  try {
    payload = JSON.stringify(data);
  } catch {
    return null;
  }
  if (payload === undefined) return null;
  return new TextEncoder().encode(JSON.stringify(payload)).length <= ADDON_PAYLOAD_MAX ? payload : null;
}

/** O `payload` que chegou pelo hub de volta a valor; `undefined` se não é JSON (descartado). */
export function decodeAddonPayload(payload: unknown): unknown {
  if (typeof payload !== "string") return undefined;
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return undefined;
  }
}
