import clsx from "clsx";
import { type FormEvent, useState } from "react";
import { ApiError } from "@shared/host/api";
import { desktopPermission, requestDesktopPermission } from "@shared/host/notify";
import { useT } from "@shared/i18n";
import { initialRouteOptions, routeFromStops, useWatchedRoute } from "@shared/lib/eve-route";
import { leftHighSec } from "@shared/lib/eve-watch";
import { useEveGateCamps, useEveRoute } from "@shared/lib/queries-eve";
import { Button } from "@shared/ui/Button";
import { Notice } from "@shared/ui/Notice";
import { Spinner } from "@shared/ui/Spinner";
import { EveGateList, gateDangerColor } from "@shared/components/EveGateList";
import { EveRouteDetours } from "@shared/components/EveRouteDetours";
import { EveRouteChoices, EveRouteMode, EveRouteStops } from "@shared/components/EveRouteFields";
import { EveSystem } from "@shared/components/EveSystem";
import { AddonShortcutRows } from "@shared/components/AddonShortcutRows";

/** Gate camps e rotas do EVE (ADR 0080): confere a rota e escolhe a vigiada (quem vigia é a página de fundo, RouteWatch). */
export function EveGatesView() {
  const t = useT();
  const { route: watched, setRoute } = useWatchedRoute();
  const [stops, setStops] = useState(watched?.stops ?? ["", ""]);
  const [highSec, setHighSec] = useState(watched?.highSec ?? true);
  const [options, setOptions] = useState(() => initialRouteOptions(watched));
  const route = useEveRoute(watched);
  const camps = useEveGateCamps();
  const gates = route.data?.hops.flatMap((hop) => hop.gates) ?? [];
  const threats = [...new Set(gates.map((gate) => gate.system))].join(", ");

  function check(event: FormEvent) {
    event.preventDefault();
    const next = routeFromStops(stops, highSec, options);
    if (!next) return;
    if (desktopPermission() === "default") void requestDesktopPermission();
    setRoute(next);
  }

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.gatesTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.killSource")}</p>
          <p className="mt-1 text-sm text-ink-500">{t("eve.safetyTip")}</p>
        </header>


        {!camps.isError && camps.data?.live === false ? <Notice tone="warning">{t("eve.notLive")}</Notice> : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.routeTitle")}</h2>
          <form onSubmit={check} className="flex flex-col gap-3">
            <EveRouteStops stops={stops} onChange={setStops} />
            <EveRouteMode highSec={highSec} onChange={setHighSec} />
            <EveRouteChoices options={options} onChange={setOptions} />
            <Button type="submit" loading={route.isLoading} className="self-start">
              {t("eve.routeCheck")}
            </Button>
          </form>
          {route.isError ? <Notice tone="error">{route.error instanceof ApiError ? route.error.message : t("eve.routeFailed")}</Notice> : null}
          {route.data && !route.isError ? (
            <>
              {threats ? (
                <Notice tone={gates.some((gate) => gate.camped) ? "error" : "warning"}>{t("eve.routeCamped", { count: route.data.hops.length - 1, systems: threats })}</Notice>
              ) : route.data.live ? (
                <Notice>{t("eve.routeClear", { count: route.data.hops.length - 1 })}</Notice>
              ) : null}
              <EveRouteDetours
                avoided={route.data.avoided}
                systems={route.data.hops.map(({ system, wormhole }) => ({ name: system, wormhole }))}
                outside={leftHighSec(route.data.hops, watched?.highSec === true)}
                wormholesDown={route.data.wormholesDown}
              />
              <div className="flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 text-xs text-ink-500">{t("eve.routeHint")}</p>
                <Button size="sm" variant="secondary" onClick={() => setRoute(null)}>
                  {t("eve.routeStop")}
                </Button>
              </div>
              <p className="text-xs text-ink-500">{t("eve.colorLegend")}</p>
              <ol className="flex flex-wrap items-center gap-1">
                {route.data.hops.map((hop, index) => (
                  // Com os dados atrasados, nenhuma cor: verde diria que está livre.
                  <li key={index} className={clsx("rounded-lg border border-line px-2 py-1 text-xs", route.data.live && gateDangerColor(hop.kills, hop.gates.some((gate) => gate.camped)))}>
                    <EveSystem name={hop.system} security={hop.security} />
                    {hop.kills > 0 ? (
                      <span className="text-ink-300" title={t("eve.systemKills", { count: hop.kills })}>
                        {" "}
                        · <span className="sr-only">{t("eve.systemKills", { count: hop.kills })}</span>
                        <span aria-hidden="true">{hop.kills}</span>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
              {gates.length > 0 ? <EveGateList gates={gates} /> : null}
            </>
          ) : null}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.campsTitle")}</h2>
          {camps.isPending ? <Spinner size={20} label={t("eve.campsTitle")} /> : null}
          {camps.isError ? <Notice tone="error">{camps.error instanceof ApiError ? camps.error.message : t("eve.campsFailed")}</Notice> : null}
          {!camps.isError && camps.data?.live && camps.data.gates.length === 0 ? <p className="text-sm text-ink-400">{t("eve.campsEmpty")}</p> : null}
          {camps.data && camps.data.gates.length > 0 ? <EveGateList gates={camps.data.gates} /> : null}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.shortcutsTitle")}</h2>
          <p className="text-xs text-ink-500">{t("eve.routeShortcutHint")}</p>
          <div className="max-w-md">
            <AddonShortcutRows />
          </div>
        </section>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
