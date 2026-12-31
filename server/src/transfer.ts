import { isDeepStrictEqual } from "node:util";
import type { Store } from "./store.ts";

/**
 * Os dados de um lado para o outro, com os nomes de campo do JSON que o NextParty exporta (`export-data.sql`). Datas em
 * milissegundos.
 */
export type Data = Partial<Record<TableName, Record<string, unknown>[]>>;

type TableName = keyof typeof TABLES;

/** Campo do JSON → coluna. `networks` antes de `members`, que aponta para ela. */
const TABLES = {
  people: { id: "id", name: "name" },
  fits: { id: "id", communityId: "community_id", userId: "user_id", ship: "ship", name: "name", eft: "eft", folder: "folder", createdAt: "created_at" },
  marks: { id: "id", communityId: "community_id", userId: "user_id", name: "name", note: "note", hostile: "hostile" },
  links: { id: "id", channelId: "channel_id", from: "origin", to: "destination", signature: "signature", type: "type", mass: "mass", createdAt: "created_at", expiresAt: "expires_at" },
  networks: { id: "id", name: "name", ownerId: "owner_id", public: "public", approval: "approval", inviteCode: "invite_code", createdAt: "created_at" },
  members: { networkId: "network_id", userId: "user_id", role: "role", pending: "pending", active: "active", joinedAt: "joined_at" },
} as const;
const FLAGS = new Set(["hostile", "public", "approval", "pending", "active"]);
/** As que guardam também o nome em minúsculas. */
const KEYED = new Set<string>(["marks", "networks"]);

const tables = Object.entries(TABLES) as [TableName, Record<string, string>][];
const sorted = (rows: readonly Record<string, unknown>[]) => rows.map((row) => JSON.stringify(row)).sort();

export function exportData(store: Store): Data {
  const data: Data = {};
  for (const [table, fields] of tables) {
    data[table] = store.all<Record<string, unknown>>(`SELECT * FROM ${table}`).map((row) =>
      Object.fromEntries(Object.entries(fields).map(([field, column]) => [field, FLAGS.has(field) ? row[column] === 1 : row[column]])),
    );
  }
  return data;
}

/**
 * Grava tudo ou nada, uma vez só, e confere relendo linha por linha. Devolve quantas de cada. `{}` começa um serviço
 * novo, sem dados de antes.
 */
export function importData(store: Store, data: Data, now = Date.now()): Record<string, number> {
  return store.transaction(() => {
    if (store.ready) throw new Error("Este serviço já recebeu os dados: nada foi mudado.");
    const counts: Record<string, number> = {};
    for (const [table, fields] of tables) {
      const rows = data[table] ?? [];
      if (!Array.isArray(rows)) throw new Error(`${table}: não é uma lista`);
      const columns = [...Object.values(fields), ...(KEYED.has(table) ? ["name_key"] : [])];
      const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
      const expected = rows.map((row) => Object.fromEntries(Object.keys(fields).map((field) => [field, row[field]])));
      for (const row of expected) {
        const values = Object.entries(row).map(([field, value]) => (FLAGS.has(field) ? Number(value) : (value as string | number | null)));
        store.run(sql, ...values, ...(KEYED.has(table) ? [String(row.name).toLowerCase()] : []));
      }
      const saved = exportData(store)[table]!;
      if (!isDeepStrictEqual(sorted(saved), sorted(expected))) throw new Error(`${table}: o que foi gravado não é igual ao que veio; nada foi mudado.`);
      counts[table] = saved.length;
    }
    store.run("INSERT INTO meta (key, value) VALUES ('imported', ?)", new Date(now).toISOString());
    return counts;
  });
}
