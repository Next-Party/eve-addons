import { join } from "node:path";

/** O volume do serviço. */
export const DATA_DIR = process.env.DATA_DIR ?? ".";
export const DATA_FILE = join(DATA_DIR, "eve-addons.db");
/** A cópia diária, sempre no mesmo lugar: quem hospeda a leva para fora do servidor. */
export const BACKUP_FILE = join(DATA_DIR, "backup", "eve-addons.db");
