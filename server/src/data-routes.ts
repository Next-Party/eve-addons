import { randomInt, randomUUID } from "node:crypto";
import type { Events } from "./events.ts";
import { Refusal } from "./refusal.ts";
import type { Store } from "./store.ts";
import { type Identity, readId } from "./token.ts";

/*
  O que os addons do EVE guardam: builds, marcas do ThreatScan, o mapa de wormholes de cada sala e as redes de intel. As
  regras e as respostas são as do NextParty, de onde isto saiu (ADR 0080). O que a pessoa pode vem no token.
*/

const MAX_LINKS = 200;
const MAX_FITS = 500;
const MAX_MARKS = 2000;
const MAX_MARKS_PER_REQUEST = 500;
const MAX_EFT = 8000;
const MAX_ALERT_CHANNELS = 20;
/** O relatório do ThreatScan, já codificado pela página. */
const MAX_SCAN = 4000;
const MAX_NETWORKS_PER_PERSON = 20;
const MAX_MEMBERS = 500;
const MAX_FOUND = 20;
const HOUR_MS = 60 * 60_000;
/** Perto de fechar, o wormhole dura no máximo mais isto. */
const END_OF_LIFE_MS = 4 * HOUR_MS;
const CODE_LENGTH = 10;
const CODE_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
/** A primeira linha do formato EFT: "[Nave, Nome da build]". */
const EFT_HEADER = /^\[([^,\]]{1,100}),\s*([^\]]{1,100})\]/;

const MEMBER = 0;
const MODERATOR = 1;
const OWNER = 2;
const ROLES = ["member", "moderator", "owner"] as const;

export interface Call {
  identity: Identity;
  query: URLSearchParams;
  /** O corpo em JSON; vazio sem corpo. */
  body: Record<string, unknown>;
  params: readonly string[];
}

export interface Route {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: RegExp;
  addons: readonly string[];
  handle(call: Call): unknown;
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const bool = (value: unknown) => (typeof value === "boolean" ? value : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function dataRoutes(readStore: () => Store | null, events: Pick<Events, "publish">, now: () => number): Route[] {
  /** O banco, com os dados de antes já dentro. */
  const store = (): Store => {
    const open = readStore();
    if (!open?.ready) throw new Refusal(503, "data_loading");
    return open;
  };

  const id = (value: string): string => {
    const read = readId(value);
    if (!read) throw new Refusal(404, "not_found");
    return read;
  };

  // ------------------------------------------------------------------ comunidades

  /** Uma comunidade da pessoa; com `write`, uma em que ela escreve. */
  function community({ communities }: Identity, value: string, write: boolean): string {
    const found = id(value);
    const access = communities.get(found);
    if (!access) throw new Refusal(404, "unknown_community");
    if (write && !access.post) throw new Refusal(403, "forbidden");
    return found;
  }

  /** É da pessoa, ou ela modera a comunidade de onde é. */
  const changes = ({ sub, communities }: Identity, row: { user_id: string; community_id: string | null }) =>
    row.user_id === sub || (row.community_id !== null && communities.get(row.community_id)?.moderate === true);

  // ------------------------------------------------------------------ builds

  interface FitRow {
    id: string;
    community_id: string | null;
    user_id: string;
    ship: string;
    name: string;
    eft: string;
    folder: string;
    created_at: number;
    author: string | null;
  }
  const fitDto = (identity: Identity, row: FitRow) => ({
    id: row.id,
    ship: row.ship,
    name: row.name,
    eft: row.eft,
    author: row.author ?? "",
    canDelete: changes(identity, row),
    createdAt: new Date(row.created_at).toISOString(),
    folder: row.folder,
  });

  /** Sem comunidade, as builds pessoais de quem lê. */
  function listFits({ identity, params: [scope] }: Call) {
    const [where, value] = scope ? ["f.community_id = ?", community(identity, scope, false)] : ["f.community_id IS NULL AND f.user_id = ?", identity.sub];
    return store()
      .all<FitRow>(`SELECT f.*, p.name AS author FROM fits f LEFT JOIN people p ON p.id = f.user_id WHERE ${where} ORDER BY f.created_at DESC`, value!)
      .map((row) => fitDto(identity, row));
  }

  function addFit({ identity, body, params: [scope] }: Call) {
    const communityId = scope ? community(identity, scope, true) : null;
    const eft = typeof body.eft === "string" ? body.eft.trim() : "";
    const header = EFT_HEADER.exec(eft);
    if (!header || eft.length > MAX_EFT) throw new Refusal(400, "bad_fit");
    const db = store();
    return db.transaction(() => {
      const used = communityId ? db.count("fits WHERE community_id = ?", communityId) : db.count("fits WHERE community_id IS NULL AND user_id = ?", identity.sub);
      if (used >= MAX_FITS) throw new Refusal(400, "too_many_fits");
      db.remember(identity.sub, identity.name);
      const row: FitRow = {
        id: randomUUID(),
        community_id: communityId,
        user_id: identity.sub,
        ship: header[1]!.trim(),
        name: header[2]!.trim(),
        eft,
        folder: clean(body.folder, 60),
        created_at: now(),
        author: identity.name,
      };
      db.run(
        "INSERT INTO fits (id, community_id, user_id, ship, name, eft, folder, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        row.id, row.community_id, row.user_id, row.ship, row.name, row.eft, row.folder, row.created_at,
      );
      return fitDto(identity, row);
    });
  }

  function ownFit({ identity, params }: Call): string {
    const row = store().one<FitRow>("SELECT * FROM fits WHERE id = ?", id(params[0]!));
    if (!row || !changes(identity, row)) throw new Refusal(404, "unknown_fit");
    return row.id;
  }

  // ------------------------------------------------------------------ marcas

  interface MarkRow {
    id: string;
    community_id: string;
    user_id: string;
    name: string;
    note: string;
    hostile: number;
    author: string | null;
  }

  /** As marcas de todas as comunidades de quem lê. */
  function listMarks({ identity }: Call) {
    const db = store();
    return [...identity.communities.keys()]
      .flatMap((communityId) => db.all<MarkRow>("SELECT m.*, p.name AS author FROM marks m LEFT JOIN people p ON p.id = m.user_id WHERE m.community_id = ?", communityId))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((row) => ({
        id: row.id,
        communityId: row.community_id,
        name: row.name,
        level: row.hostile ? "high" : "safe",
        note: row.note,
        author: row.author ?? "",
        canDelete: changes(identity, row),
      }));
  }

  /** Marcar de novo um nome troca a marca da própria pessoa; a de outra fica. */
  function addMarks({ identity, body, params }: Call): void {
    const communityId = community(identity, params[0]!, true);
    const added = new Map<string, { name: string; note: string; hostile: number }>();
    for (const item of list(body.marks)) {
      const { name: rawName, note, level } = (item ?? {}) as Record<string, unknown>;
      const name = clean(rawName, 64);
      const key = name.toLowerCase();
      if (name && !added.has(key)) added.set(key, { name, note: clean(note, 80), hostile: level === "safe" ? 0 : 1 });
    }
    if (added.size === 0 || added.size > MAX_MARKS_PER_REQUEST) throw new Refusal(400, "bad_marks");
    const db = store();
    db.transaction(() => {
      db.remember(identity.sub, identity.name);
      for (const [key, mark] of added) {
        db.run("DELETE FROM marks WHERE community_id = ? AND user_id = ? AND name_key = ?", communityId, identity.sub, key);
        db.run(
          "INSERT INTO marks (id, community_id, user_id, name, name_key, note, hostile) VALUES (?, ?, ?, ?, ?, ?, ?)",
          randomUUID(), communityId, identity.sub, mark.name, key, mark.note, mark.hostile,
        );
      }
      if (db.count("marks WHERE community_id = ?", communityId) > MAX_MARKS) throw new Refusal(400, "too_many_marks");
    });
    events.publish("eve.marks.updated", { communityId }, { community: communityId });
  }

  function removeMark({ identity, params }: Call): void {
    const db = store();
    const row = db.one<MarkRow>("SELECT * FROM marks WHERE id = ?", id(params[0]!));
    // Quem saiu da comunidade não mexe mais nem nas próprias.
    if (!row || !identity.communities.has(row.community_id) || !changes(identity, row)) throw new Refusal(404, "unknown_mark");
    db.run("DELETE FROM marks WHERE id = ?", row.id);
    events.publish("eve.marks.updated", { communityId: row.community_id }, { community: row.community_id });
  }

  // ------------------------------------------------------------------ mapa de wormholes da sala

  interface LinkRow {
    id: string;
    origin: string;
    destination: string;
    signature: string;
    type: string;
    mass: number;
    expires_at: number;
  }
  const linkDto = (row: LinkRow) => ({
    id: row.id,
    from: row.origin,
    to: row.destination,
    signature: row.signature,
    type: row.type,
    mass: row.mass,
    expiresAt: new Date(row.expires_at).toISOString(),
  });

  /** O token vale para uma sala: vê o mapa quem vê a sala; mexe nele quem escreve nela. */
  function room({ identity, params }: Call, write: boolean): string {
    const wanted = id(params[0]!);
    if (identity.channel?.id !== wanted) throw new Refusal(404, "unknown_channel");
    if (write && !identity.channel.write) throw new Refusal(403, "forbidden");
    return wanted;
  }

  function listLinks(call: Call) {
    return store().all<LinkRow>("SELECT * FROM links WHERE channel_id = ? AND expires_at > ? ORDER BY created_at", room(call, false), now()).map(linkDto);
  }

  function addLink(call: Call) {
    const channelId = room(call, true);
    const { body } = call;
    const origin = clean(body.from, 40);
    if (!origin) throw new Refusal(400, "no_origin");
    const db = store();
    const at = now();
    // Os fechados saem de vez aqui: o mapa não precisa de um trabalho de limpeza.
    db.run("DELETE FROM links WHERE channel_id = ? AND expires_at <= ?", channelId, at);
    if (db.count("links WHERE channel_id = ?", channelId) >= MAX_LINKS) throw new Refusal(400, "too_many_links");
    const hours = typeof body.hours === "number" && body.hours > 0 && body.hours <= 48 ? body.hours : 24;
    const row: LinkRow = {
      id: randomUUID(),
      origin,
      destination: clean(body.to, 40),
      signature: clean(body.signature, 7).toUpperCase(),
      type: clean(body.type, 4).toUpperCase(),
      mass: 0,
      expires_at: Math.round(at + hours * HOUR_MS),
    };
    db.run(
      "INSERT INTO links (id, channel_id, origin, destination, signature, type, mass, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      row.id, channelId, row.origin, row.destination, row.signature, row.type, row.mass, at, row.expires_at,
    );
    return linkDto(row);
  }

  function updateLink(call: Call) {
    const channelId = room(call, true);
    const { body } = call;
    const db = store();
    const row = db.one<LinkRow>("SELECT * FROM links WHERE id = ? AND channel_id = ?", id(call.params[1]!), channelId);
    if (!row) throw new Refusal(404, "unknown_link");
    if (typeof body.to === "string") row.destination = clean(body.to, 40);
    if (body.mass === 0 || body.mass === 1 || body.mass === 2) row.mass = body.mass;
    if (body.endOfLife === true) row.expires_at = Math.min(row.expires_at, now() + END_OF_LIFE_MS);
    db.run("UPDATE links SET destination = ?, mass = ?, expires_at = ? WHERE id = ?", row.destination, row.mass, row.expires_at, row.id);
    return linkDto(row);
  }

  function removeLink(call: Call): void {
    const channelId = room(call, true);
    store().run("DELETE FROM links WHERE id = ? AND channel_id = ?", id(call.params[1]!), channelId);
  }

  // ------------------------------------------------------------------ redes de intel

  interface NetworkRow {
    id: string;
    name: string;
    owner_id: string;
    public: number;
    approval: number;
    invite_code: string;
  }
  interface MemberRow {
    network_id: string;
    user_id: string;
    role: number;
    pending: number;
    active: number;
  }
  type MineRow = NetworkRow & MemberRow & { members: number; requests: number };

  const member = (networkId: string, userId: string) => store().one<MemberRow>("SELECT * FROM members WHERE network_id = ? AND user_id = ?", networkId, userId);
  const membersOf = (networkId: string) => store().all<MemberRow>("SELECT * FROM members WHERE network_id = ?", networkId);
  const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  const networkName = (value: unknown) => {
    const name = typeof value === "string" ? value.trim() : "";
    if (name.length < 3 || name.length > 40) throw new Refusal(400, "bad_network_name");
    return name;
  };

  /** As redes da pessoa, as que pediu para entrar incluídas; com `networkId`, só aquela. */
  function mine(sub: string, networkId: string | null = null) {
    return store()
      .all<MineRow>(
        `SELECT n.*, m.*, (SELECT count(*) FROM members o WHERE o.network_id = n.id AND o.pending = 0) AS members,
           (SELECT count(*) FROM members o WHERE o.network_id = n.id AND o.pending = 1) AS requests
         FROM members m JOIN networks n ON n.id = m.network_id WHERE m.user_id = ?1 AND (?2 IS NULL OR n.id = ?2)`,
        sub,
        networkId,
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((row) => ({
        id: row.id,
        name: row.name,
        public: row.public === 1,
        approval: row.approval === 1,
        role: ROLES[row.role]!,
        pending: row.pending === 1,
        active: row.active === 1,
        members: row.members,
        // Só quem decide vê os pedidos.
        requests: row.role !== MEMBER && row.pending === 0 ? row.requests : 0,
      }));
  }

  /** Quem está na rede (e quem acabou de sair) relê a lista. */
  function tellMembers(networkId: string, also: readonly string[] = []): void {
    events.publish("eve.networks.updated", { networkId }, { users: new Set([...membersOf(networkId).map((row) => row.user_id), ...also]) });
  }

  function searchNetworks({ identity, query }: Call) {
    const term = (query.get("q") ?? "").trim().toLowerCase();
    if (term.length < 2) return [];
    return store()
      .all<NetworkRow & { members: number; joined: number }>(
        `SELECT n.*, (SELECT count(*) FROM members o WHERE o.network_id = n.id AND o.pending = 0) AS members,
           EXISTS (SELECT 1 FROM members o WHERE o.network_id = n.id AND o.user_id = ?) AS joined
         FROM networks n WHERE n.public = 1 AND instr(n.name_key, ?) > 0 ORDER BY members DESC, n.name LIMIT ?`,
        identity.sub,
        term,
        MAX_FOUND,
      )
      .map((row) => ({ id: row.id, name: row.name, approval: row.approval === 1, members: row.members, joined: row.joined === 1 }));
  }

  function createNetwork({ identity, body }: Call) {
    const name = networkName(body.name);
    const db = store();
    const networkId = randomUUID();
    db.transaction(() => {
      if (db.count("members WHERE user_id = ?", identity.sub) >= MAX_NETWORKS_PER_PERSON) throw new Refusal(400, "too_many_networks");
      db.remember(identity.sub, identity.name);
      const at = now();
      // Na dúvida, quem entra espera: é o que segura o infiltrado.
      db.run(
        "INSERT INTO networks (id, name, name_key, owner_id, public, approval, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        networkId, name, name.toLowerCase(), identity.sub, body.public === true ? 1 : 0, body.approval === false ? 0 : 1, newCode(), at,
      );
      db.run("INSERT INTO members (network_id, user_id, role, pending, active, joined_at) VALUES (?, ?, ?, 0, 1, ?)", networkId, identity.sub, OWNER, at);
    });
    return mine(identity.sub, networkId)[0];
  }

  /** Os membros e, para quem decide, os pedidos e o convite. */
  function networkDetail({ identity, params }: Call) {
    const networkId = id(params[0]!);
    const network = mine(identity.sub, networkId)[0];
    if (!network) throw new Refusal(404, "unknown_network");
    // Quem ainda espera vê só que pediu.
    if (network.pending) return { network, inviteCode: null, members: [] };
    const decides = network.role !== "member";
    const db = store();
    const members = db
      .all<MemberRow & { name: string | null }>("SELECT m.*, p.name FROM members m LEFT JOIN people p ON p.id = m.user_id WHERE m.network_id = ?", networkId)
      .filter((row) => decides || row.pending === 0)
      .map((row) => ({ ...row, name: row.name ?? "" }))
      .sort((a, b) => b.pending - a.pending || b.role - a.role || a.name.localeCompare(b.name));
    return {
      network,
      inviteCode: decides ? db.one<NetworkRow>("SELECT * FROM networks WHERE id = ?", networkId)!.invite_code : null,
      members: members.map((row) => ({ userId: row.user_id, name: row.name, role: ROLES[row.role]!, pending: row.pending === 1 })),
    };
  }

  /** A rede da qual a pessoa é membro aceito e dona. */
  function owned({ identity, params }: Call, refusal: "owner_updates" | "owner_deletes"): NetworkRow {
    const networkId = id(params[0]!);
    const network = member(networkId, identity.sub)?.pending === 0 ? store().one<NetworkRow>("SELECT * FROM networks WHERE id = ?", networkId) : undefined;
    if (!network) throw new Refusal(404, "unknown_network");
    if (network.owner_id !== identity.sub) throw new Refusal(403, refusal);
    return network;
  }

  function updateNetwork(call: Call): void {
    const { body } = call;
    const network = owned(call, "owner_updates");
    const name = body.name === undefined || body.name === null ? network.name : networkName(body.name);
    const flag = (value: unknown, current: number) => (bool(value) === null ? current : Number(value));
    store().run(
      "UPDATE networks SET name = ?, name_key = ?, public = ?, approval = ? WHERE id = ?",
      name, name.toLowerCase(), flag(body.public, network.public), flag(body.approval, network.approval), network.id,
    );
    tellMembers(network.id);
  }

  function removeNetwork(call: Call): void {
    const network = owned(call, "owner_deletes");
    const users = membersOf(network.id).map((row) => row.user_id);
    store().run("DELETE FROM networks WHERE id = ?", network.id);
    events.publish("eve.networks.updated", { networkId: network.id }, { users: new Set(users) });
  }

  function enter({ identity }: Call, network: NetworkRow | undefined, refusal: "unknown_network" | "bad_invite") {
    if (!network) throw new Refusal(404, refusal);
    if (!member(network.id, identity.sub)) {
      const db = store();
      if (db.count("members WHERE user_id = ?", identity.sub) >= MAX_NETWORKS_PER_PERSON) throw new Refusal(400, "too_many_networks");
      if (db.count("members WHERE network_id = ?", network.id) >= MAX_MEMBERS) throw new Refusal(400, "network_full");
      db.remember(identity.sub, identity.name);
      db.run("INSERT INTO members (network_id, user_id, role, pending, active, joined_at) VALUES (?, ?, ?, ?, 1, ?)", network.id, identity.sub, MEMBER, network.approval, now());
      tellMembers(network.id);
    }
    return mine(identity.sub, network.id)[0];
  }

  /** Só para quem é dono ou modera a rede. */
  function decide({ identity, params }: Call): string {
    const networkId = id(params[0]!);
    const me = member(networkId, identity.sub);
    if (me?.pending !== 0) throw new Refusal(404, "unknown_network");
    if (me.role === MEMBER) throw new Refusal(403, "moderators_only");
    return networkId;
  }

  function newInvite(call: Call) {
    const networkId = decide(call);
    const inviteCode = newCode();
    store().run("UPDATE networks SET invite_code = ? WHERE id = ?", inviteCode, networkId);
    return { inviteCode };
  }

  function setActive({ identity, body, params }: Call): void {
    const changed = store().run("UPDATE members SET active = ? WHERE network_id = ? AND user_id = ?", body.active === true ? 1 : 0, id(params[0]!), identity.sub);
    if (changed === 0) throw new Refusal(404, "unknown_network");
  }

  function approve(call: Call): void {
    const networkId = decide(call);
    const changed = store().run("UPDATE members SET pending = 0 WHERE network_id = ? AND user_id = ? AND pending = 1", networkId, id(call.params[1]!));
    if (changed === 0) throw new Refusal(404, "unknown_request");
    tellMembers(networkId);
  }

  /** Moderador ou membro comum, só pelo dono. */
  function setRole({ identity, body, params }: Call): void {
    const networkId = id(params[0]!);
    if (member(networkId, identity.sub)?.role !== OWNER) throw new Refusal(404, "unknown_network");
    const role = body.moderator === true ? MODERATOR : MEMBER;
    const changed = store().run("UPDATE members SET role = ? WHERE network_id = ? AND user_id = ? AND pending = 0 AND role <> ?", role, networkId, id(params[1]!), OWNER);
    if (changed === 0) throw new Refusal(404, "unknown_member");
    tellMembers(networkId);
  }

  /** Tirar alguém (o dono, qualquer um; o moderador, só membro comum e pedido) ou sair. O dono não sai: apaga a rede. */
  function removeMember({ identity, params }: Call): void {
    const networkId = id(params[0]!);
    const userId = id(params[1]!);
    const me = member(networkId, identity.sub);
    const target = member(networkId, userId);
    if (!me || !target) throw new Refusal(404, "unknown_member");
    if (target.role === OWNER) throw new Refusal(400, "owner_stays");
    if (userId !== identity.sub && (me.pending === 1 || me.role <= target.role)) throw new Refusal(403, "moderators_remove");
    store().run("DELETE FROM members WHERE network_id = ? AND user_id = ?", networkId, userId);
    tellMembers(networkId, [userId]);
  }

  // ------------------------------------------------------------------ avisos à frota

  /**
   * Pede ajuda ou avisa de algo suspeito sem escrever no jogo. Vai às redes de intel escolhidas e às comunidades com o
   * Roster EVE em que a pessoa escreve; a página de cada um mostra só o que interessa a ele.
   */
  function alert({ identity, body }: Call): void {
    const channels = [...new Set(list(body.channels).map((channel) => clean(channel, 64)).filter(Boolean))].slice(0, MAX_ALERT_CHANNELS);
    const text = clean(body.text, 120);
    const scan = typeof body.scan === "string" && body.scan.length > 0 && body.scan.length <= MAX_SCAN ? body.scan : null;
    const networks = [...new Set(list(body.networks).map(readId).filter((network) => network !== null))].slice(0, MAX_NETWORKS_PER_PERSON);
    // Página de antes das redes: só o servidor.
    const guild = bool(body.guild) ?? !Array.isArray(body.networks);
    if (!text && !scan) throw new Refusal(400, "empty_alert");
    if (!guild && networks.length === 0) throw new Refusal(400, "no_targets");
    // No servidor, quem recebe é quem vigia o mesmo canal: sem canal, ninguém.
    if (guild && networks.length === 0 && channels.length === 0 && !scan) throw new Refusal(400, "no_channel");

    const payload = { id: randomUUID(), from: identity.name, channels, system: clean(body.system, 40), text, scan };
    let sent = false;
    // Em duas redes, um aviso só: a primeira dá o nome.
    const told = new Set<string>();
    for (const networkId of networks) {
      if (member(networkId, identity.sub)?.pending !== 0) continue;
      const users = membersOf(networkId).filter((row) => row.pending === 0 && row.active === 1).map((row) => row.user_id);
      if (users.length === 0) continue;
      const fresh = users.filter((user) => !told.has(user));
      for (const user of fresh) told.add(user);
      const { name } = store().one<NetworkRow>("SELECT * FROM networks WHERE id = ?", networkId)!;
      events.publish("eve.alert", { ...payload, network: name }, { users: new Set(fresh) });
      sent = true;
    }
    if (guild) {
      for (const [communityId, access] of identity.communities) {
        if (!access.roster || !access.post) continue;
        events.publish("eve.alert", { ...payload, network: null }, { community: communityId });
        sent = true;
      }
    }
    if (!sent) throw new Refusal(400, networks.length === 0 ? "no_roster" : "no_network_heard");
  }

  // ------------------------------------------------------------------ rotas

  const ALERTS = ["eve-intel", "eve-local"];
  const route = (method: Route["method"], path: string, addons: readonly string[], handle: Route["handle"]): Route => ({
    method,
    path: new RegExp(`^/api/v1/${path.replaceAll(":id", "([0-9a-fA-F-]{32,36})")}$`),
    addons,
    handle,
  });
  const byCode = (code: string) => store().one<NetworkRow>("SELECT * FROM networks WHERE invite_code = ?", code.trim().toLowerCase());
  const openNetwork = (value: string) => store().one<NetworkRow>("SELECT * FROM networks WHERE id = ? AND public = 1", id(value));
  return [
    route("GET", "fits(?:/:id)?", ["eve-fits"], listFits),
    route("POST", "fits(?:/:id)?", ["eve-fits"], addFit),
    route("PATCH", "fits/:id", ["eve-fits"], (call) => void store().run("UPDATE fits SET folder = ? WHERE id = ?", clean(call.body.folder, 60), ownFit(call))),
    route("DELETE", "fits/:id", ["eve-fits"], (call) => void store().run("DELETE FROM fits WHERE id = ?", ownFit(call))),

    route("GET", "marks", ["eve-local"], listMarks),
    route("POST", "marks/:id", ["eve-local"], addMarks),
    route("DELETE", "marks/:id", ["eve-local"], removeMark),

    route("GET", "map/:id", ["eve-wormholes"], listLinks),
    route("POST", "map/:id", ["eve-wormholes"], addLink),
    route("PATCH", "map/:id/:id", ["eve-wormholes"], updateLink),
    route("DELETE", "map/:id/:id", ["eve-wormholes"], removeLink),

    route("POST", "alert", ALERTS, alert),
    route("GET", "networks", ALERTS, ({ identity }) => mine(identity.sub)),
    route("GET", "networks/search", ALERTS, searchNetworks),
    route("POST", "networks", ALERTS, createNetwork),
    route("POST", "networks/join/([^/]{1,64})", ALERTS, (call) => enter(call, byCode(call.params[0]!), "bad_invite")),
    route("GET", "networks/:id", ALERTS, networkDetail),
    route("PATCH", "networks/:id", ALERTS, updateNetwork),
    route("DELETE", "networks/:id", ALERTS, removeNetwork),
    route("POST", "networks/:id/join", ALERTS, (call) => enter(call, openNetwork(call.params[0]!), "unknown_network")),
    route("POST", "networks/:id/invite", ALERTS, newInvite),
    route("PUT", "networks/:id/active", ALERTS, setActive),
    route("POST", "networks/:id/members/:id/approve", ALERTS, approve),
    route("PUT", "networks/:id/members/:id/role", ALERTS, setRole),
    route("DELETE", "networks/:id/members/:id", ALERTS, removeMember),
  ];
}
