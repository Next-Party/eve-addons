/* Recebe os dados de quem hospedava os addons, em JSON na entrada: `node src/import.ts < dados.json` (server/README.md). */
import { text } from "node:stream/consumers";
import { DATA_FILE } from "./data-file.ts";
import { Store } from "./store.ts";
import { type Data, importData } from "./transfer.ts";

const store = new Store(DATA_FILE);
console.log("Gravado e conferido:", importData(store, JSON.parse(await text(process.stdin)) as Data));
store.close();
