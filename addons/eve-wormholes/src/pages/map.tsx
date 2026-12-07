import { startPage } from "@shared/page";
import { MapPanel } from "../MapPanel";

startPage({ addon: "eve-wormholes", role: "panel", panel: "map" }, MapPanel);
