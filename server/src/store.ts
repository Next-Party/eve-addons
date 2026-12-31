import { mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

/** `*_key`: o texto em minúsculas (o `lower` do SQLite só conhece o ASCII). Datas em milissegundos. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS fits (
  id TEXT PRIMARY KEY, community_id TEXT, user_id TEXT NOT NULL, ship TEXT NOT NULL, name TEXT NOT NULL, eft TEXT NOT NULL,
  folder TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS fits_community ON fits (community_id);
CREATE INDEX IF NOT EXISTS fits_user ON fits (user_id);
CREATE TABLE IF NOT EXISTS marks (
  id TEXT PRIMARY KEY, community_id TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL,
  note TEXT NOT NULL, hostile INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS marks_community ON marks (community_id, user_id, name_key);
CREATE INDEX IF NOT EXISTS marks_user ON marks (user_id);
CREATE TABLE IF NOT EXISTS links (
  id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, origin TEXT NOT NULL, destination TEXT NOT NULL, signature TEXT NOT NULL,
  type TEXT NOT NULL, mass INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS links_channel ON links (channel_id);
CREATE TABLE IF NOT EXISTS networks (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL, owner_id TEXT NOT NULL, public INTEGER NOT NULL,
  approval INTEGER NOT NULL, invite_code TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS networks_owner ON networks (owner_id);
CREATE TABLE IF NOT EXISTS members (
  network_id TEXT NOT NULL REFERENCES networks (id) ON DELETE CASCADE, user_id TEXT NOT NULL, role INTEGER NOT NULL,
  pending INTEGER NOT NULL, active INTEGER NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (network_id, user_id)) STRICT;
CREATE INDEX IF NOT EXISTS members_user ON members (user_id);
`;

/** Os ids que não existem mais no NextParty. */
export interface Gone {
  users: readonly string[];
  communities: readonly string[];
  channels: readonly string[];
}

/** O banco do serviço: um arquivo SQLite no volume dele. As consultas ficam junto de cada rota (data-routes.ts). */
export class Store {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    this.db = new DatabaseSync(file, { timeout: 5_000 });
    // `secure_delete`: o que a pessoa apagou não fica nas páginas livres do arquivo.
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000;");
    this.db.exec(SCHEMA);
  }

  all<T>(sql: string, ...values: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...values) as T[];
  }

  one<T>(sql: string, ...values: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...values) as T | undefined;
  }

  count(sql: string, ...values: SQLInputValue[]): number {
    return this.one<{ n: number }>(`SELECT count(*) AS n FROM ${sql}`, ...values)!.n;
  }

  run(sql: string, ...values: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...values).changes);
  }

  /** Tudo ou nada. */
  transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Falso até os dados de quem hospedava antes entrarem (import.ts): sem eles, uma lista vazia pareceria perda. */
  get ready(): boolean {
    return this.one("SELECT 1 FROM meta WHERE key = 'imported'") !== undefined;
  }

  /** O nome de quem escreve algo que os outros veem. */
  remember(id: string, name: string): void {
    this.run("INSERT INTO people (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name WHERE name <> excluded.name", id, name);
  }

  /** De quem e de onde há dados guardados: o NextParty confere quais ainda existem. */
  owners(): { users: string[]; communities: string[]; channels: string[] } {
    const ids = (sql: string) => this.all<{ id: string }>(sql).map(({ id }) => id);
    return {
      users: ids("SELECT id FROM people UNION SELECT user_id FROM fits UNION SELECT user_id FROM marks UNION SELECT user_id FROM members UNION SELECT owner_id FROM networks"),
      communities: ids("SELECT community_id AS id FROM fits WHERE community_id IS NOT NULL UNION SELECT community_id FROM marks"),
      channels: ids("SELECT channel_id AS id FROM links GROUP BY channel_id"),
    };
  }

  /** Apaga tudo destas contas, comunidades e salas, como a exclusão delas no NextParty. */
  forget({ users, communities, channels }: Gone): void {
    this.transaction(() => {
      for (const id of users) {
        this.run("DELETE FROM people WHERE id = ?", id);
        this.run("DELETE FROM fits WHERE user_id = ?", id);
        this.run("DELETE FROM marks WHERE user_id = ?", id);
        this.run("DELETE FROM networks WHERE owner_id = ?", id);
        this.run("DELETE FROM members WHERE user_id = ?", id);
      }
      for (const id of communities) {
        this.run("DELETE FROM fits WHERE community_id = ?", id);
        this.run("DELETE FROM marks WHERE community_id = ?", id);
      }
      for (const id of channels) this.run("DELETE FROM links WHERE channel_id = ?", id);
    });
  }

  /** O que a pessoa leva na exportação da conta. */
  person(id: string) {
    const date = (at: number) => new Date(at).toISOString();
    return {
      fits: this.all<{ community_id: string | null; eft: string; folder: string; created_at: number }>("SELECT community_id, eft, folder, created_at FROM fits WHERE user_id = ?", id).map((row) => ({
        communityId: row.community_id,
        eft: row.eft,
        folder: row.folder,
        createdAt: date(row.created_at),
      })),
      marks: this.all<{ community_id: string; name: string; note: string; hostile: number }>("SELECT community_id, name, note, hostile FROM marks WHERE user_id = ?", id).map((row) => ({
        communityId: row.community_id,
        name: row.name,
        note: row.note,
        hostile: row.hostile === 1,
      })),
      networks: this.all<{ network_id: string; name: string; role: number; pending: number; active: number; joined_at: number }>(
        "SELECT m.network_id, n.name, m.role, m.pending, m.active, m.joined_at FROM members m JOIN networks n ON n.id = m.network_id WHERE m.user_id = ?",
        id,
      ).map((row) => ({ networkId: row.network_id, name: row.name, role: row.role, pending: row.pending === 1, active: row.active === 1, joinedAt: date(row.joined_at) })),
    };
  }

  /** Uma cópia inteira e consistente do banco, com o serviço no ar. Só aparece em `file` quando está pronta. */
  backup(file: string): void {
    mkdirSync(dirname(file), { recursive: true });
    rmSync(`${file}.parcial`, { force: true });
    this.db.prepare("VACUUM INTO ?").run(`${file}.parcial`);
    renameSync(`${file}.parcial`, file);
  }

  close(): void {
    this.db.close();
  }
}
