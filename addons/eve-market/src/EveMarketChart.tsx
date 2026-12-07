import { type PointerEvent, useState } from "react";
import { useT } from "@shared/i18n";
import { dateTimeFormat, numberFormat } from "@shared/i18n/intl";
import { type EveMarketPeriod, PERIODS, priceChange, priceScale } from "./eve-market";
import type { EveMarketItem } from "@shared/lib/queries-eve-tools";
import { Button } from "@shared/ui/Button";


const isk = (value: number) => numberFormat({ maximumFractionDigits: value < 1000 ? 2 : 0 }).format(value);
const day = (date: string) => dateTimeFormat({ day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(date));

/** O preço médio por dia, na escala em que a mudança aparece, e a quantidade negociada logo abaixo. */
export function EveMarketChart({ history, hub, initialPeriod = 30 }: { history: EveMarketItem["history"]; hub: string; initialPeriod?: EveMarketPeriod }) {
  const t = useT();
  // O período começa no padrão do painel (opção do cartão) e a pessoa troca na hora, sem mudar o padrão.
  const [period, setPeriod] = useState<EveMarketPeriod>(initialPeriod);
  const [hover, setHover] = useState<number | null>(null);
  const days = history.slice(-period);
  if (days.length < 2) return null;

  const prices = days.map(({ average }) => average);
  const { low, high } = priceScale(prices);
  const x = (index: number) => (index / (days.length - 1)) * 100;
  const y = (price: number) => 100 - ((price - low) / (high - low)) * 100;
  const busiest = Math.max(...days.map(({ volume }) => volume), 1);
  const change = numberFormat({ style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(priceChange(prices));
  const shown = hover === null ? null : (days[hover] ?? null);

  function move(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setHover(Math.min(days.length - 1, Math.max(0, Math.round(((event.clientX - left) / width) * (days.length - 1)))));
  }

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center gap-3 text-sm text-ink-300">
        <span className="min-w-0 flex-1">
          {t("eve.marketHistory", { hub, count: days.length })} <strong className="text-ink-100">{change}</strong>
        </span>
        {PERIODS.map((value) => (
          <Button key={value} size="sm" variant={value === period ? "primary" : "secondary"} aria-pressed={value === period} onClick={() => setPeriod(value)}>
            {t("eve.marketDays", { count: value })}
          </Button>
        ))}
      </figcaption>
      <div className="flex gap-3 text-xs text-ink-500 tabular-nums">
        <div className="flex h-44 flex-col justify-between text-right">
          <span>{isk(high)}</span>
          <span>{isk((high + low) / 2)}</span>
          <span>{isk(low)}</span>
        </div>
        <div className="relative min-w-0 flex-1 touch-none" onPointerMove={move} onPointerLeave={() => setHover(null)}>
          <svg
            role="img"
            aria-label={t("eve.marketChart", { first: isk(prices[0]!), last: isk(prices.at(-1)!), change })}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-44 w-full overflow-visible border-y border-line"
          >
            <line x1="0" x2="100" y1="50" y2="50" className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <polyline points={prices.map((price, index) => `${x(index)},${y(price)}`).join(" ")} fill="none" className="stroke-brand-400" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <div aria-hidden="true" className="mt-2 flex h-8 items-end gap-px">
            {days.map((entry, index) => (
              <span key={entry.date} style={{ height: `${(entry.volume / busiest) * 100}%` }} className={`min-w-0 flex-1 rounded-t-sm ${index === hover ? "bg-ink-300" : "bg-base-600"}`} />
            ))}
          </div>
          <div className="mt-1 flex justify-between">
            <span>{day(days[0]!.date)}</span>
            <span>{day(days.at(-1)!.date)}</span>
          </div>
          {shown && hover !== null ? (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute top-0 h-44 border-l border-line-strong" style={{ left: `${x(hover)}%` }} />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-base-900 bg-brand-400"
                style={{ left: `${x(hover)}%`, top: `calc(${y(shown.average) / 100} * 11rem)` }}
              />
              <p className="pointer-events-none absolute top-1 rounded-lg border border-line-strong bg-base-900 px-2 py-1 whitespace-nowrap text-ink-100" style={{ left: `${x(hover)}%`, transform: `translateX(${-x(hover)}%)` }}>
                {day(shown.date)}: {isk(shown.average)} ISK
                <span className="block text-ink-400">{t("eve.marketTraded", { count: numberFormat().format(shown.volume) })}</span>
              </p>
            </>
          ) : null}
        </div>
      </div>
    </figure>
  );
}
