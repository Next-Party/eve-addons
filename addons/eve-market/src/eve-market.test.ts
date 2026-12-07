import { describe, expect, it } from "vitest";
import { marketOptions, priceChange, priceScale } from "./eve-market";

describe("eve-market", () => {
  it("a escala mostra a mudança e nunca fica sem altura", () => {
    expect(priceScale([100, 110])).toEqual({ low: 99, high: 111 });
    const flat = priceScale([50, 50]);
    expect(flat.high).toBeGreaterThan(flat.low);
    expect(priceScale([0, 0])).toEqual({ low: 0, high: 1 });
    expect(priceChange([100, 80, 150])).toBeCloseTo(0.5);
    expect(priceChange([0, 5])).toBe(0);
  });
});

describe("marketOptions", () => {
  it("as opções do cartão viram o jeito de abrir o item; valor estranho vira o padrão", () => {
    expect(marketOptions(true, "90", "Amarr")).toEqual({ everywhere: true, period: 90, hub: "Amarr" });
    expect(marketOptions(false, "30", "none")).toEqual({ everywhere: false, period: 30, hub: null });
    expect(marketOptions(false, "7", "")).toEqual({ everywhere: false, period: 30, hub: null });
  });
});
