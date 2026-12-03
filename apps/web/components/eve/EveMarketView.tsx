"use client";

import { useDeferredValue, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { numberFormat } from "@/lib/i18n/intl";
import { useEveMarket, useEveTypes } from "@/lib/queries-eve-tools";

const MAX_RESULTS = 20;

const isk = (value: number | null) => (value === null ? "—" : numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value));
const amount = (value: number) => numberFormat().format(value);

/** Mercado do EVE (ADR 0080): acha o item pelo nome e compara o preço nos cinco centros de comércio. */
export function EveMarketView() {
  const t = useT();
  const types = useEveTypes();
  const [search, setSearch] = useState("");
  const [item, setItem] = useState<{ id: number; name: string } | null>(null);
  const market = useEveMarket(item?.id ?? null);
  const term = useDeferredValue(search.trim().toLowerCase());
  const results =
    term.length < 2
      ? []
      : Object.entries(types.data ?? {})
          .filter(([name]) => name.toLowerCase().includes(term))
          // Quem começa com o que foi digitado vem antes; no empate, o nome mais curto.
          .sort(([a], [b]) => Number(b.toLowerCase().startsWith(term)) - Number(a.toLowerCase().startsWith(term)) || a.length - b.length)
          .slice(0, MAX_RESULTS);
  const days = market.data?.history ?? [];
  const peak = Math.max(...days.map((day) => day.average), 0);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.marketTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.marketLead")}</p>
        </header>
        <Input label={t("eve.marketSearch")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="PLEX" maxLength={80} />
        {types.isError ? <Notice tone="error">{t("eve.marketTypesFailed")}</Notice> : null}
        {term.length >= 2 && types.isSuccess && results.length === 0 ? <p className="text-sm text-ink-400">{t("eve.marketNone")}</p> : null}
        {results.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {results.map(([name, id]) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={item?.id === id}
                  onClick={() => setItem({ id, name })}
                  className="flex items-center gap-2 rounded-lg border border-line-strong bg-base-850 px-2 py-1 text-sm text-ink-200 hover:bg-base-800 aria-pressed:border-brand-500"
                >
                  <Avatar name={name} src={`https://images.evetech.net/types/${id}/icon?size=32`} id={String(id)} size={20} shape="square" />
                  {name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {item ? (
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-ink-100">{item.name}</h2>
            {market.isPending ? <Spinner size={20} label={item.name} /> : null}
            {market.isError ? <Notice tone="error">{market.error instanceof ApiError ? market.error.message : t("eve.marketFailed")}</Notice> : null}
            {market.data ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-ink-500">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">{t("eve.marketHub")}</th>
                        <th className="py-2 pr-3 text-right font-semibold">{t("eve.marketSell")}</th>
                        <th className="py-2 pr-3 text-right font-semibold">{t("eve.marketVolume")}</th>
                        <th className="py-2 pr-3 text-right font-semibold">{t("eve.marketBuy")}</th>
                        <th className="py-2 text-right font-semibold">{t("eve.marketVolume")}</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {market.data.hubs.map((hub) => (
                        <tr key={hub.hub} className="border-t border-line text-ink-300">
                          <td className="py-2 pr-3 font-medium text-ink-100">{hub.hub}</td>
                          <td className="py-2 pr-3 text-right">{isk(hub.sell)}</td>
                          <td className="py-2 pr-3 text-right">{amount(hub.sellVolume)}</td>
                          <td className="py-2 pr-3 text-right">{isk(hub.buy)}</td>
                          <td className="py-2 text-right">{amount(hub.buyVolume)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {days.length > 0 && peak > 0 ? (
                  <figure>
                    <figcaption className="mb-2 text-xs text-ink-500">
                      {t("eve.marketHistory", { hub: market.data.hubs[0]?.hub ?? "", price: isk(days.at(-1)?.average ?? null) })}
                    </figcaption>
                    <div className="flex h-24 items-end gap-0.5">
                      {days.map((day) => (
                        <div
                          key={day.date}
                          title={`${day.date}: ${isk(day.average)} · ${amount(day.volume)}`}
                          style={{ height: `${(day.average / peak) * 100}%` }}
                          className="min-w-0 flex-1 rounded-t-sm bg-brand-500"
                        />
                      ))}
                    </div>
                  </figure>
                ) : null}
              </>
            ) : null}
          </section>
        ) : null}
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
