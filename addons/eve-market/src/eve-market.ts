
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
