import { startPage } from "@shared/page";
import { ThreatsPanel } from "../ThreatsPanel";

// Abre exatamente na largura das colunas que a pessoa escolheu ("Ao lado do nome").
startPage({ addon: "eve-local", role: "panel", panel: "threats", autoWidth: true }, ThreatsPanel);
