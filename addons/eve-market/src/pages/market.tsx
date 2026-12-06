import { startPage } from "@shared/page";
import { MarketPanel } from "../MarketPanel";

startPage({ addon: "eve-market", role: "panel", panel: "market" }, MarketPanel);
