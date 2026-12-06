import { startPage } from "@shared/page";
import { EveLocalWatch } from "../EveLocalWatch";

startPage({ addon: "eve-local", role: "background" }, EveLocalWatch);
