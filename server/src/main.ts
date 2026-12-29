import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { createApp } from "./app.ts";
import type { GateWatch } from "./gate-watch.ts";
import { KillFeed } from "./kill-feed.ts";
import { Scout } from "./scout.ts";
import { loadMap } from "./static-data.ts";
import { readKeys } from "./token.ts";

const keys = readKeys(process.env.NEXTPARTY_PUBLIC_KEY ?? "");
if (keys.length === 0) throw new Error("Defina NEXTPARTY_PUBLIC_KEY (veja server/README.md).");
/** Desligado por padrão: o limite do zKillboard é por IP, e só pode haver um leitor nele. */
const readsFeed = process.env.ZKILLBOARD_FEED === "on";

const feed = new KillFeed({ fetch, pauseFile: join(process.env.DATA_DIR ?? ".", "zkillboard-pause.json") });
let watch: GateWatch | null = null;

const server = createServer(
  { requestTimeout: 10_000, headersTimeout: 5_000 },
  createApp({ watch: () => watch, feed, scout: new Scout({ fetch }), keys, audience: process.env.AUDIENCE ?? "https://eve.nextpartyapp.com" }),
);
server.maxConnections = 500;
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
    watch ??= await loadMap(fetch);
    if (readsFeed) await feed.runOnce(watch);
  } catch (error) {
    console.warn(`A passada falhou; tenta de novo em 10 s: ${String(error)}`);
  }
  await sleep(10_000, undefined, { signal: stop.signal }).catch(() => undefined);
}
