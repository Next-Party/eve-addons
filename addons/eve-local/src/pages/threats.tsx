import { startPage } from "@shared/page";
import { ThreatsPanel } from "../ThreatsPanel";

startPage({ addon: "eve-local", role: "panel", panel: "threats" }, ThreatsPanel);
