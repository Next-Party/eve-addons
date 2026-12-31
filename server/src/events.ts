import type { Identity } from "./token.ts";

export type EventName = "eve.alert" | "eve.marks.updated" | "eve.networks.updated";

/** Quem recebe: estas pessoas ou quem está nesta comunidade. */
export type Target = { users: ReadonlySet<string> } | { community: string };

export interface EventPage {
  /** De onde continuar no próximo pedido. */
  next: number;
  events: { name: EventName; payload: unknown }[];
}

interface Entry {
  seq: number;
  name: EventName;
  payload: unknown;
  target: Target;
}

interface Waiter {
  identity: Identity;
  answer(page: EventPage): void;
}

/** O que a página perdeu entre um pedido e outro ainda chega. */
const KEPT_MS = 2 * 60_000;
const MAX_KEPT = 1_000;
/** Abaixo do prazo do proxy e do túnel. */
export const HOLD_MS = 25_000;
/** Páginas de addon abertas ao mesmo tempo por pessoa. */
const MAX_WAITING = 16;

const reaches = ({ target }: Entry, { sub, communities }: Identity) => ("users" in target ? target.users.has(sub) : communities.has(target.community));

/**
 * O tempo real dos addons, sem passar pelo NextParty: a página faz um pedido que espera até haver algo para ela. As
 * comunidades são as do token, então quem sai de uma para de receber quando ele vence.
 */
export class Events {
  private readonly now: () => number;
  private readonly holdMs: number;
  private readonly kept: Entry[] = [];
  private readonly waiting = new Set<Waiter>();
  private last: number;

  constructor(options: { now?: () => number; holdMs?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.holdMs = options.holdMs ?? HOLD_MS;
    this.last = this.now();
  }

  publish(name: EventName, payload: unknown, target: Target): void {
    // A sequência segue o relógio: depois de reiniciar, continua maior que a que as páginas guardaram.
    this.last = Math.max(this.last + 1, this.now());
    const entry: Entry = { seq: this.last, name, payload, target };
    this.kept.push(entry);
    while (this.kept.length > MAX_KEPT || (this.kept[0] && this.kept[0].seq < this.now() - KEPT_MS)) this.kept.shift();
    for (const waiter of [...this.waiting]) {
      if (reaches(entry, waiter.identity)) waiter.answer({ next: entry.seq, events: [{ name, payload }] });
    }
  }

  /** Nulo: páginas demais da mesma pessoa. Sem `after`, só diz de onde começar. */
  wait(identity: Identity, after: number | null, closed: AbortSignal): Promise<EventPage> | null {
    if (after === null) return Promise.resolve({ next: this.last, events: [] });
    const missed = this.kept.filter((entry) => entry.seq > after && reaches(entry, identity));
    if (missed.length > 0) return Promise.resolve({ next: this.last, events: missed.map(({ name, payload }) => ({ name, payload })) });
    let mine = 0;
    for (const waiter of this.waiting) if (waiter.identity.sub === identity.sub) mine += 1;
    if (mine >= MAX_WAITING) return null;
    return new Promise((resolve) => {
      const answer = (page: EventPage) => {
        clearTimeout(timer);
        closed.removeEventListener("abort", quiet);
        this.waiting.delete(waiter);
        resolve(page);
      };
      const quiet = () => answer({ next: this.last, events: [] });
      const waiter: Waiter = { identity, answer };
      const timer = setTimeout(quiet, this.holdMs);
      closed.addEventListener("abort", quiet);
      this.waiting.add(waiter);
    });
  }
}
