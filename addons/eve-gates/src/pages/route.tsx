import { startPage } from "@shared/page";
import { RoutePanel } from "../RoutePanel";

startPage({ addon: "eve-gates", role: "panel", panel: "route" }, RoutePanel);
