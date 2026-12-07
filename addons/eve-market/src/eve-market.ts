
/** A faixa do gráfico: do menor ao maior preço, com folga. A partir do zero, mudança nenhuma apareceria. */
export function priceScale(prices: readonly number[]): { low: number; high: number } {
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  const room = (max - min) * 0.1 || max * 0.05 || 1;
  return { low: Math.max(0, min - room), high: max + room };
}

/** Quanto mudou do primeiro ao último dia (0.1 = 10%). */
export function priceChange(prices: readonly number[]): number {
  const first = prices[0];
  return first ? prices.at(-1)! / first - 1 : 0;
}

/** Os períodos do gráfico, em dias. */
export const PERIODS = [30, 90] as const;
export type EveMarketPeriod = (typeof PERIODS)[number];

/** O jeito como cada item abre: no painel sobre o jogo vem das opções do cartão; na interface, o padrão. */
export interface EveMarketOptions {
  /** "Todos os locais de venda" já ligado ao escolher o item. */
  everywhere: boolean;
  period: EveMarketPeriod;
  /** O centro de comércio com a linha marcada na tabela; nulo, nenhum. */
  hub: string | null;
}

export const DEFAULT_MARKET_OPTIONS: EveMarketOptions = { everywhere: false, period: 30, hub: null };

/** As opções do cartão (textos do manifesto) no formato da tela; valor que não serve vira o padrão. */
export function marketOptions(everywhere: boolean, period: string, hub: string): EveMarketOptions {
  return { everywhere, period: period === "90" ? 90 : 30, hub: hub === "none" || !hub ? null : hub };
}
