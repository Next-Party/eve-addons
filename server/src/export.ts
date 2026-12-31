/* Todos os dados do serviço, em JSON na saída, no formato do import.ts: `node src/export.ts > dados.json`. */
import { DATA_FILE } from "./data-file.ts";
import { Store } from "./store.ts";
import { exportData } from "./transfer.ts";

const store = new Store(DATA_FILE);
process.stdout.write(JSON.stringify(exportData(store)));
store.close();
