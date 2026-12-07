import { startPage } from "@shared/page";
import { FitsPanel } from "../FitsPanel";

startPage({ addon: "eve-fits", role: "panel", panel: "fits" }, FitsPanel);
