import { startPage } from "@shared/page";
import { MarketInterface } from "../MarketInterface";

startPage({ addon: "eve-market", role: "interface" }, MarketInterface);
