import clsx from "clsx";
import { useDeferredValue, useMemo, useState } from "react";
import { ApiError } from "@shared/host/api";
import { useT } from "@shared/i18n";
import { numberFormat } from "@shared/i18n/intl";
import { EveSystem } from "@shared/components/EveSystem";
import { searchNames } from "@shared/lib/eve-watch";
import { useEveMarket, useEveMarketPlaces, useEveTypes } from "@shared/lib/queries-eve-tools";
import { Avatar } from "@shared/ui/Avatar";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";
import { Spinner } from "@shared/ui/Spinner";
import { ToggleRow } from "@shared/ui/ToggleRow";
import { EveMarketChart } from "./EveMarketChart";
import { DEFAULT_MARKET_OPTIONS, type EveMarketOptions } from "./eve-market";
import { type EveItem, EveMarketTree } from "./EveMarketTree";

const MAX_RESULTS = 20;

/** O ícone do item no servidor de imagens do EVE: blueprint e fórmula têm o deles (o `icon` responde 400). */
function typeIcon(id: number, name: string): string {
  const variation = /\b(Blueprint|Formula)\b/.test(name) ? "bp" : "icon";
  return `https://images.evetech.net/types/${id}/${variation}?size=32`;
}

const isk = (value: number | null) => (value === null ? "—" : numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value));
const amount = (value: number) => numberFormat().format(value);

/** Mercado do EVE (ADR 0080): acha o item pelo nome ou pela categoria e mostra onde comprar. Também abre sobre o jogo. */
export function EveMarketView({ options = DEFAULT_MARKET_OPTIONS }: { options?: EveMarketOptions }) {
  const t = useT();
  const types = useEveTypes();
  const [search, setSearch] = useState("");
  const [item, setItem] = useState<EveItem | null>(null);
  const term = useDeferredValue(search.trim().toLowerCase());
  const results = term.length < 2 ? [] : searchNames(types.data ?? {}, term, MAX_RESULTS);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.marketTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.marketLead")}</p>
        </header>
        {types.isError ? <Notice tone="error">{t("eve.marketTypesFailed")}</Notice> : null}
        <div className="grid items-start gap-6 md:grid-cols-[17rem_minmax(0,1fr)]">
          <EveMarketTree selected={item?.id ?? null} onPick={setItem} />
          <div className="flex min-w-0 flex-col gap-6">
            <Input label={t("eve.marketSearch")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="PLEX" maxLength={80} />
            {term.length >= 2 && types.isPending ? <Spinner size={16} label={t("eve.marketSearch")} /> : null}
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
                      <Avatar name={name} src={typeIcon(id, name)} id={String(id)} size={20} shape="square" />
                      {name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {item ? <ItemPrices key={item.id} item={item} options={options} /> : null}
          </div>
        </div>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

const CELL = "py-2 pr-3 text-right";
const HEAD = "py-2 pr-3 font-semibold";
const BEST = "font-bold text-success-400";

function ItemPrices({ item, options }: { item: EveItem; options: EveMarketOptions }) {
  const t = useT();
  const market = useEveMarket(item.id);
  // Cada item novo começa como a opção manda; a pessoa ainda liga e desliga na hora.
  const [everywhere, setEverywhere] = useState(options.everywhere);
  const places = useEveMarketPlaces(everywhere ? item.id : null);
  // Onde comprar mais barato (menor venda) e onde vender mais caro (maior compra).
  const best = useMemo(() => {
    const hubs = market.data?.hubs ?? [];
    const sells = hubs.map((hub) => hub.sell).filter((value): value is number => value !== null);
    const buys = hubs.map((hub) => hub.buy).filter((value): value is number => value !== null);
    return { sell: sells.length ? Math.min(...sells) : null, buy: buys.length ? Math.max(...buys) : null };
  }, [market.data]);
  const failed = (error: unknown) => <Notice tone="error">{error instanceof ApiError ? error.message : t("eve.marketFailed")}</Notice>;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-ink-100">{item.name}</h2>
      {market.isPending ? <Spinner size={20} label={item.name} /> : null}
      {market.isError ? failed(market.error) : null}
      {market.data ? (
        <>
          <p className="text-xs text-ink-500">{t("eve.marketBestHint")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className={HEAD}>{t("eve.marketHub")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketSell")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketSellVolume")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketBuy")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketBuyVolume")}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {market.data.hubs.map((hub) => (
                  <tr key={hub.hub} className={clsx("border-t border-line text-ink-300", hub.hub === options.hub && "bg-brand-500/10")}>
                    <td className="py-2 pr-3 font-medium text-ink-100">
                      {hub.hub}
                      {hub.hub === options.hub ? <span className="ml-2 text-xs font-normal text-brand-300">{t("eve.marketHubHighlighted")}</span> : null}
                    </td>
                    <td className={clsx(CELL, hub.sell !== null && hub.sell === best.sell && BEST)} title={hub.sell === best.sell ? t("eve.marketBestBuyHere") : undefined}>
                      {isk(hub.sell)}
                    </td>
                    <td className={CELL}>{amount(hub.sellVolume)}</td>
                    <td className={clsx(CELL, hub.buy !== null && hub.buy === best.buy && BEST)} title={hub.buy === best.buy ? t("eve.marketBestSellHere") : undefined}>
                      {isk(hub.buy)}
                    </td>
                    <td className={CELL}>{amount(hub.buyVolume)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <EveMarketChart history={market.data.history} hub={market.data.hubs[0]?.hub ?? ""} initialPeriod={options.period} />
        </>
      ) : null}

      <ToggleRow label={t("eve.marketPlaces")} description={t("eve.marketPlacesHint")} checked={everywhere} onChange={setEverywhere} />
      {everywhere && places.isPending ? <Spinner size={20} label={t("eve.marketPlaces")} /> : null}
      {everywhere && places.isError ? failed(places.error) : null}
      {everywhere && places.data?.length === 0 ? <p className="text-sm text-ink-400">{t("eve.marketPlacesEmpty")}</p> : null}
      {everywhere && places.data && places.data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-500">
              <tr>
                <th className={HEAD}>{t("eve.marketPlace")}</th>
                <th className={`${HEAD} text-right`}>{t("eve.marketSell")}</th>
                <th className={`${HEAD} text-right`}>{t("eve.marketVolume")}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {places.data.map((place, index) => (
                <tr key={index} className="border-t border-line text-ink-300">
                  <td className="py-2 pr-3">
                    <EveSystem name={place.system} security={place.security} />
                    <span className="block text-xs text-ink-500">{place.place ?? t("eve.marketStructure")}</span>
                  </td>
                  <td className={CELL}>{isk(place.price)}</td>
                  <td className={CELL}>{amount(place.volume)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
