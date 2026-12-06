import { startPage } from "@shared/page";
import { LocalInterface } from "../LocalInterface";

startPage({ addon: "eve-local", role: "interface" }, LocalInterface);
