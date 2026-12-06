import type { EveIntelReport } from "@shared/lib/eve-intel";

/** A mensagem da página de fundo com o que ela leu agora. */
export const INTEL_MESSAGE = "intel";

/** O que só a página de fundo sabe (ela é quem lê os logs) e a interface e o painel mostram. */
export interface IntelLive {
  found: boolean | null;
  available: string[];
  system: string | null;
  reports: EveIntelReport[];
}
