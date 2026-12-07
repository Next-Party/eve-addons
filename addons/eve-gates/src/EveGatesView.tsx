import clsx from "clsx";
import { type FormEvent, useState } from "react";
import { ApiError } from "@shared/host/api";
import { desktopPermission, requestDesktopPermission } from "@shared/host/notify";
import { useT } from "@shared/i18n";
import { useWatchedRoute } from "@shared/lib/eve-route";
import { eveSecurity } from "@shared/lib/eve-watch";
import { formatRelativeTime } from "@shared/lib/format";
import { type EveGateActivity, useEveGateCamps, useEveRoute } from "@shared/lib/queries-eve";
import { Button } from "@shared/ui/Button";
import { CloseIcon } from "@shared/ui/icons";
import { Notice } from "@shared/ui/Notice";
import { Spinner } from "@shared/ui/Spinner";
import { EveSystemInput } from "@shared/components/EveSystemInput";

function SystemName({ name, value }: { name: string; value: number }) {
  return (
    <span className="font-medium text-ink-100">
      {name} <span className="text-xs text-ink-500">{eveSecurity(value)}</span>
    </span>
  );
}

function GateLine({ gate }: { gate: EveGateActivity }) {
  const t = useT();
  return (
    <p className={gate.camped ? "text-xs font-semibold text-danger-400" : "text-xs text-warning-400"}>
      {gate.camped ? `${t("eve.gateCamp", { system: gate.to })} · ` : null}
      {t("eve.gateKills", { count: gate.kills, system: gate.to })} · {formatRelativeTime(gate.lastKillAt)}
    </p>
  );
}

/** Cor de fundo: verde sem mortes na última hora, amarelo com alguma, vermelho com camp. */
function dangerColor(kills: number, camped: boolean): string {
  return camped ? "bg-danger-500/20" : kills > 0 ? "bg-warning-400/15" : "bg-success-500/10";
}

/** Com origem e destino (o `MaxStops` da API). */
const MAX_STOPS = 10;

/** Gate camps e rotas do EVE (ADR 0080): confere a rota e escolhe a vigiada (quem vigia é a página de fundo, RouteWatch). */
export function EveGatesView() {
  const t = useT();
  const { route: watched, setRoute } = useWatchedRoute();
  const [stops, setStops] = useState(watched?.stops ?? ["", ""]);
  const [highSec, setHighSec] = useState(watched?.highSec ?? true);
  const route = useEveRoute(watched);
  const camps = useEveGateCamps();
  const gates = route.data?.hops.flatMap((hop) => hop.gates) ?? [];
  const threats = [...new Set(gates.map((gate) => gate.system))].join(", ");

  function check(event: FormEvent) {
    event.preventDefault();
    if (desktopPermission() === "default") void requestDesktopPermission();
    setRoute({ stops: stops.map((stop) => stop.trim()), highSec });
  }

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.gatesTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.killSource")}</p>
          <p className="mt-1 text-sm text-ink-500">{t("eve.safetyTip")}</p>
        </header>


        {camps.data?.live === false ? <Notice tone="warning">{t("eve.notLive")}</Notice> : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.routeTitle")}</h2>
          <form onSubmit={check} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              {stops.map((stop, index) => (
                <EveSystemInput
                  key={index}
                  label={t(index === 0 ? "eve.routeFrom" : index < stops.length - 1 ? "eve.routeVia" : "eve.routeTo")}
                  value={stop}
                  onChange={(event) => setStops(stops.map((other, at) => (at === index ? event.target.value : other)))}
                  placeholder={["Jita", "Amarr"][index]}
                  containerClassName="w-44"
                  required
                  trailing={
                    stops.length > 2 && index > 0 ? (
                      <Button size="icon" variant="ghost" aria-label={t("eve.routeRemoveStop", { system: stop })} onClick={() => setStops(stops.filter((_, at) => at !== index))}>
                        <CloseIcon size={14} />
                      </Button>
                    ) : null
                  }
                />
              ))}
              {stops.length < MAX_STOPS ? (
                <Button variant="secondary" onClick={() => setStops([...stops, ""])}>
                  {t("eve.routeAddStop")}
                </Button>
              ) : null}
            </div>
            <fieldset className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-200">
              <legend className="sr-only">{t("eve.routeMode")}</legend>
              {([true, false] as const).map((safest) => (
                <label key={String(safest)} className="flex items-start gap-2">
                  <input type="radio" name="eve-route-mode" checked={highSec === safest} onChange={() => setHighSec(safest)} className="mt-1 accent-brand-500" />
                  <span>
                    {t(safest ? "eve.routeSafest" : "eve.routeShortest")}
                    <span className="block text-xs text-ink-500">{t(safest ? "eve.routeSafestHint" : "eve.routeShortestHint")}</span>
                  </span>
                </label>
              ))}
            </fieldset>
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
                  <li key={index} className={clsx("rounded-lg border border-line px-2 py-1 text-xs", route.data.live && dangerColor(hop.kills, hop.gates.some((gate) => gate.camped)))}>
                    <SystemName name={hop.system} value={hop.security} />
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
              {gates.length > 0 ? (
                <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[14px] border border-line-strong bg-base-850">
                  {gates.map((gate, index) => (
                    <li key={index} className={clsx("px-4 py-2 text-sm", dangerColor(gate.kills, gate.camped))}>
                      <SystemName name={gate.system} value={gate.security} />
                      <GateLine gate={gate} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.campsTitle")}</h2>
          {camps.isPending ? <Spinner size={20} label={t("eve.campsTitle")} /> : null}
          {camps.isError ? <Notice tone="error">{t("eve.campsFailed")}</Notice> : null}
          {camps.data?.live && camps.data.gates.length === 0 ? <p className="text-sm text-ink-400">{t("eve.campsEmpty")}</p> : null}
          {camps.data && camps.data.gates.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[14px] border border-line-strong bg-base-850">
              {camps.data.gates.map((gate) => (
                <li key={`${gate.system}>${gate.to}`} className={clsx("px-4 py-2 text-sm", dangerColor(gate.kills, gate.camped))}>
                  <SystemName name={gate.system} value={gate.security} />
                  <GateLine gate={gate} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}
