import { statSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { createApp } from "./app.ts";
import { BACKUP_FILE, DATA_DIR, DATA_FILE } from "./data-file.ts";
import { Esi } from "./esi.ts";
import { Events } from "./events.ts";
import type { GateWatch } from "./gate-watch.ts";
import { KillFeed } from "./kill-feed.ts";
import { Market } from "./market.ts";
import { Scout } from "./scout.ts";
import { loadMap } from "./static-data.ts";
import { Store } from "./store.ts";
import { readKeys } from "./token.ts";

const keys = readKeys(process.env.NEXTPARTY_PUBLIC_KEY ?? "");
if (keys.length === 0) throw new Error("Defina NEXTPARTY_PUBLIC_KEY (veja server/README.md).");
/** Desligado por padrão: o limite do zKillboard é por IP, e só pode haver um leitor nele. */
const readsFeed = process.env.ZKILLBOARD_FEED === "on";

const feed = new KillFeed({ fetch, pauseFile: join(DATA_DIR, "zkillboard-pause.json") });
let watch: GateWatch | null = null;
let store: Store | null = null;
const esi = new Esi({ fetch });

const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;
let nextBackup = 0;

/** A cópia do dia. Falhou (disco cheio), tenta de novo em uma hora, e o serviço segue. */
function backUp(open: Store): void {
  if (Date.now() < nextBackup || !open.ready) return;
  try {
    const last = statSync(BACKUP_FILE, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (last + DAY_MS <= Date.now()) open.backup(BACKUP_FILE);
    nextBackup = Math.max(last + DAY_MS, Date.now() + HOUR_MS);
  } catch (error) {
    nextBackup = Date.now() + HOUR_MS;
    console.warn(`A cópia do banco falhou: ${String(error)}`);
  }
}

const server = createServer(
  { requestTimeout: 10_000, headersTimeout: 5_000 },
  createApp({
    watch: () => watch,
    feed,
    scout: new Scout({ fetch }),
    market: new Market({ esi, fetch }),
    esi,
    events: new Events(),
    store: () => store,
    keys,
    audience: process.env.AUDIENCE ?? "https://eve.nextpartyapp.com",
  }),
);
/** Cada página que ouve os avisos segura uma. */
server.maxConnections = 1_000;
const port = Number(process.env.PORT ?? 8080);
server.listen(port, () => console.log(`eve-addons-api na porta ${port}; zKillboard ${readsFeed ? "ligado" : "desligado"}.`));

const stop = new AbortController();
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    stop.abort();
    server.close();
    server.closeAllConnections();
    // Uma leitura no meio não segura o desligamento.
    setTimeout(() => process.exit(0), 1_000).unref();
  });
}

while (!stop.signal.aborted) {
  try {
    // Sem o banco, só os dados guardados ficam fora: rotas, camps e mercado seguem.
    store ??= new Store(DATA_FILE);
    backUp(store);
  } catch (error) {
    console.warn(`O banco não abriu; tenta de novo em 10 s: ${String(error)}`);
  }
  try {
    watch ??= await loadMap(fetch);
    if (readsFeed) await feed.runOnce(watch);
  } catch (error) {
    console.warn(`A passada falhou; tenta de novo em 10 s: ${String(error)}`);
  }
  await sleep(10_000, undefined, { signal: stop.signal }).catch(() => undefined);
}
