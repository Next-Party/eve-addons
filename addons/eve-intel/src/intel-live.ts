import type { EveIntelReport } from "@shared/lib/eve-intel";

/** A mensagem da página de fundo com o que ela leu agora. */
export const INTEL_MESSAGE = "intel";

/** O que só a página de fundo sabe (ela é quem lê os logs) e a interface e o painel mostram. */
export interface IntelLive {
  found: boolean | null;
  available: string[];
  system: string | null;
  reports: EveIntelReport[];
  /** Os vizinhos não vieram (o serviço fora do ar): nada perto será avisado. */
  failed?: string;
}

/** O atalho "open" foi apertado: o painel abre os Ajustes já com o teclado, ou fecha se já estavam abertos. */
export const INTEL_OPEN = "intel.open";

/**
 * A tecla padrão do atalho "open", a mesma do manifesto. O store de atalhos do host só conhece os ids antigos; o host
 * novo ignora esta e usa a que a pessoa escolheu, e o antigo registra esta.
 */
export const OPEN_SHORTCUT = "Ctrl+Alt+KeyI";
