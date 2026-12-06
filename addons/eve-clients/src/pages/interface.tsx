import { startPage } from "@shared/page";
import { EveClientsView } from "../EveClientsView";

startPage({ addon: "eve-clients", role: "interface" }, EveClientsView);
