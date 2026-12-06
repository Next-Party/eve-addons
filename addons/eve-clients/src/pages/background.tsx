import { startPage } from "@shared/page";
import { ClientsWatch } from "../ClientsWatch";

startPage({ addon: "eve-clients", role: "background" }, ClientsWatch);
