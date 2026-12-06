import { startPage } from "@shared/page";
import { EveMarketWatch } from "../EveMarketWatch";

startPage({ addon: "eve-market", role: "background" }, EveMarketWatch);
