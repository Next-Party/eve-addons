import { startPage } from "@shared/page";
import { ThreatsPanel } from "../ThreatsPanel";

// Abre na largura das colunas que a pessoa escolheu ("Ao lado do nome"), com a do manifesto como mínimo.
startPage({ addon: "eve-local", role: "panel", panel: "threats", autoWidth: true }, ThreatsPanel);
