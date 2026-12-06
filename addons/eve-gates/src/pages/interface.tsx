import { startPage } from "@shared/page";
import { EveGatesView } from "../EveGatesView";

startPage({ addon: "eve-gates", role: "interface" }, EveGatesView);
