import { createPublicKey, type KeyObject, verify } from "node:crypto";

export const ISSUER = "nextparty";
/** Folga entre os relógios dos dois servidores. */
const SKEW_S = 30;
/** O NextParty assina por 5 minutos: um token de vida longa não é dele. */
const MAX_LIFE_S = 10 * 60;

/** O que o token curto do NextParty diz nesta fase: só quem é (o id) e por qual addon. */
export interface Identity {
  sub: string;
  addon: string;
}

/** As chaves públicas (SPKI DER em base64), separadas por vírgula: com duas, dá para trocar a chave sem parar. */
export function readKeys(raw: string): KeyObject[] {
  const keys = raw.split(",").map((key) => key.trim()).filter(Boolean);
  return keys.map((key) => createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" }));
}

function json(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Confere o cabeçalho `Authorization`: assinatura ES256, emissor, audiência e prazo. Nulo se algo não bate. */
export function identify(authorization: string | undefined, keys: readonly KeyObject[], audience: string, nowMs: number): Identity | null {
  const token = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(authorization ?? "");
  if (!token) return null;
  const [, header, payload, signature] = token as unknown as [string, string, string, string];
  // O algoritmo é fixo: o que o token diz não escolhe como ele é conferido.
  if (json(header)?.alg !== "ES256") return null;
  const signed = Buffer.from(`${header}.${payload}`);
  const bytes = Buffer.from(signature, "base64url");
  if (!keys.some((key) => verify("sha256", signed, { key, dsaEncoding: "ieee-p1363" }, bytes))) return null;
  const { iss, aud, sub, addon, iat, exp } = json(payload) ?? {};
  const now = nowMs / 1000;
  if (iss !== ISSUER || aud !== audience || typeof sub !== "string" || typeof addon !== "string") return null;
  if (typeof iat !== "number" || typeof exp !== "number" || exp <= now - SKEW_S || iat > now + SKEW_S || exp - iat > MAX_LIFE_S) return null;
  return { sub, addon };
}
