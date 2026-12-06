import { startPage } from "@shared/page";
import { EveFitsView } from "../EveFitsView";

startPage({ addon: "eve-fits", role: "interface" }, EveFitsView);
