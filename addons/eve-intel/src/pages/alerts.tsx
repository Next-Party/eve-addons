import { startPage } from "@shared/page";
import { AlertsPanel } from "../AlertsPanel";

startPage({ addon: "eve-intel", role: "panel", panel: "alerts" }, AlertsPanel);
