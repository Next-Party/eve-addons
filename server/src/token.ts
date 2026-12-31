import { createPublicKey, type KeyObject, verify } from "node:crypto";

export const ISSUER = "nextparty";
/** Folga entre os relógios dos dois servidores. */
const SKEW_S = 30;
/** O NextParty assina por 5 minutos: um token de vida longa não é dele. */
const MAX_LIFE_S = 10 * 60;

/** O que a pessoa pode numa comunidade, como o NextParty disse ao assinar. */
export interface Community {
  /** Escreve nela: marca, guarda build e avisa. */
  post: boolean;
  /** Mexe no que é dos outros. */
  moderate: boolean;
  /** Tem o Roster EVE: recebe os avisos à frota. */
  roster: boolean;
}

const POST = 1;
const MODERATE = 2;
const ROSTER = 4;

/** O que o token curto do NextParty diz: quem é, por qual addon, e o que pode agora. Vale 5 minutos. */
export interface Identity {
  sub: string;
  addon: string;
  /** Vazio num token de antes de o serviço guardar dados. */
  name: string;
  communities: ReadonlyMap<string, Community>;
  /** A sala cujo mapa de wormholes a pessoa vê; `write`: escreve nela. */
  channel: { id: string; write: boolean } | null;
}

/** As chaves públicas (SPKI DER em base64), separadas por vírgula: com duas, dá para trocar a chave sem parar. */
export function readKeys(raw: string): KeyObject[] {
  const keys = raw.split(",").map((key) => key.trim()).filter(Boolean);
  return keys.map((key) => createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" }));
}

/** Um id como o NextParty escreve, com ou sem os traços; nulo se não é um. */
export function readId(value: unknown): string | null {
  const hex = typeof value === "string" ? value.toLowerCase().replaceAll("-", "") : "";
  return /^[0-9a-f]{32}$/.test(hex) ? hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : null;
}

function json(part: string): Record<string, unknown> | null {
  try {
    return record(JSON.parse(Buffer.from(part, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null);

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
  const { iss, aud, sub, addon, iat, exp, name, communities, channel } = json(payload) ?? {};
  const now = nowMs / 1000;
  if (iss !== ISSUER || aud !== audience || typeof sub !== "string" || typeof addon !== "string") return null;
  if (typeof iat !== "number" || typeof exp !== "number" || exp <= now - SKEW_S || iat > now + SKEW_S || exp - iat > MAX_LIFE_S) return null;
  const mine = new Map<string, Community>();
  for (const [key, flags] of Object.entries(record(communities) ?? {})) {
    const id = readId(key);
    if (id && typeof flags === "number") mine.set(id, { post: (flags & POST) !== 0, moderate: (flags & MODERATE) !== 0, roster: (flags & ROSTER) !== 0 });
  }
  const room = record(channel);
  const roomId = readId(room?.id);
  return { sub, addon, name: typeof name === "string" ? name : "", communities: mine, channel: roomId ? { id: roomId, write: room?.write === true } : null };
}
