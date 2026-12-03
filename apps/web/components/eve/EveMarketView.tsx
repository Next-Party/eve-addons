"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { EveMarketChart } from "@/components/eve/EveMarketChart";
import { type EveItem, EveMarketTree } from "@/components/eve/EveMarketTree";
import { OverlayShortcutRows } from "@/components/eve/OverlayShortcutRows";
import { Avatar } from "@/components/ui/Avatar";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { ToggleRow } from "@/components/ui/ToggleRow";
import { ApiError } from "@/lib/api";
import { desktopEveMarket } from "@/lib/desktop-bridge";
import { eveSecurity, searchNames } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";
import { numberFormat } from "@/lib/i18n/intl";
import { useEveMarket, useEveMarketPlaces, useEveTypes } from "@/lib/queries-eve-tools";

const MAX_RESULTS = 20;

const isk = (value: number | null) => (value === null ? "—" : numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value));
const amount = (value: number) => numberFormat().format(value);

/** Mercado do EVE (ADR 0080): acha o item pelo nome ou pela categoria e mostra onde comprar. Também abre sobre o jogo. */
export function EveMarketView() {
  const t = useT();
  const types = useEveTypes();
  const [search, setSearch] = useState("");
  const [item, setItem] = useState<EveItem | null>(null);
  const term = useDeferredValue(search.trim().toLowerCase());
  const results = term.length < 2 ? [] : searchNames(types.data ?? {}, term, MAX_RESULTS);
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(desktopEveMarket() !== null), []);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.marketTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.marketLead")}</p>
        </header>
        {inApp ? <OverlayShortcutRows ids={["market"]} /> : null}
        {types.isError ? <Notice tone="error">{t("eve.marketTypesFailed")}</Notice> : null}
        <div className="grid items-start gap-6 md:grid-cols-[17rem_minmax(0,1fr)]">
          <EveMarketTree selected={item?.id ?? null} onPick={setItem} />
          <div className="flex min-w-0 flex-col gap-6">
            <Input label={t("eve.marketSearch")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="PLEX" maxLength={80} />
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
            {item ? <ItemPrices key={item.id} item={item} /> : null}
          </div>
        </div>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

const CELL = "py-2 pr-3 text-right";
const HEAD = "py-2 pr-3 font-semibold";

function ItemPrices({ item }: { item: EveItem }) {
  const t = useT();
  const market = useEveMarket(item.id);
  const [everywhere, setEverywhere] = useState(false);
  const places = useEveMarketPlaces(everywhere ? item.id : null);
  const failed = (error: unknown) => <Notice tone="error">{error instanceof ApiError ? error.message : t("eve.marketFailed")}</Notice>;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-ink-100">{item.name}</h2>
      {market.isPending ? <Spinner size={20} label={item.name} /> : null}
      {market.isError ? failed(market.error) : null}
      {market.data ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className={HEAD}>{t("eve.marketHub")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketSell")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketVolume")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketBuy")}</th>
                  <th className={`${HEAD} text-right`}>{t("eve.marketVolume")}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {market.data.hubs.map((hub) => (
                  <tr key={hub.hub} className="border-t border-line text-ink-300">
                    <td className="py-2 pr-3 font-medium text-ink-100">{hub.hub}</td>
                    <td className={CELL}>{isk(hub.sell)}</td>
                    <td className={CELL}>{amount(hub.sellVolume)}</td>
                    <td className={CELL}>{isk(hub.buy)}</td>
                    <td className={CELL}>{amount(hub.buyVolume)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <EveMarketChart history={market.data.history} hub={market.data.hubs[0]?.hub ?? ""} />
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
                    <span className="font-medium text-ink-100">{place.system}</span> <span className="text-xs text-ink-500">{eveSecurity(place.security)}</span>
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
