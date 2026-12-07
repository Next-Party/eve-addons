/**
 * As chaves que os addons do EVE trocam entre si pelo host (`shares` e `listens` no manifesto). Quem publica e quem
 * ouve usam a mesma constante; o host só entrega o que os dois manifestos declaram.
 */

/** Os sistemas que os canais de intel citaram há pouco (eve-intel publica; eve-gates marca na rota). */
export const INTEL_SYSTEMS_KEY = "eve.intel-systems";

/** Onde a pessoa está: os vizinhos e a rota adiante (eve-intel publica; o ThreatScan usa no alcance dos avisos). */
export const AROUND_KEY = "eve.around";
