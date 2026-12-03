"use client";

import { type FormEvent, useState } from "react";
import { EveOverlayToggle } from "@/components/eve/EveOverlayToggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { Switch } from "@/components/ui/Switch";
import { ApiError } from "@/lib/api";
import { desktopPermission, requestDesktopPermission } from "@/lib/desktop-notifications";
import { eveSecurity, useEveWatch } from "@/lib/eve-watch";
import { formatRelativeTime } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { type EveGateActivity, useEveGateCamps, useEveRoute } from "@/lib/queries-eve";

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
    <p className={gate.camped ? "text-xs font-semibold text-danger-400" : "text-xs text-accent-300"}>
      {gate.camped ? `${t("eve.gateCamp", { system: gate.to })} · ` : null}
      {t("eve.gateKills", { count: gate.kills, system: gate.to })} · {formatRelativeTime(gate.lastKillAt)}
    </p>
  );
}

/** Gate camps e rotas do EVE (ADR 0080): confere a rota e escolhe a vigiada (ver EveRouteWatch). */
export function EveGatesView() {
  const t = useT();
  const { route: watched, setRoute } = useEveWatch();
  const [from, setFrom] = useState(watched?.from ?? "");
  const [to, setTo] = useState(watched?.to ?? "");
  const [highSec, setHighSec] = useState(watched?.highSec ?? false);
  const route = useEveRoute(watched);
  const camps = useEveGateCamps();
  const camped = route.data?.hops.filter((hop) => hop.gates.some((gate) => gate.camped)).map((hop) => hop.system).join(", ") ?? "";

  function check(event: FormEvent) {
    event.preventDefault();
    if (desktopPermission() === "default") void requestDesktopPermission();
    setRoute({ from: from.trim(), to: to.trim(), highSec });
  }

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.gatesTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.killSource")}</p>
        </header>

        <EveOverlayToggle />

        {camps.data?.live === false ? <Notice tone="warning">{t("eve.notLive")}</Notice> : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.routeTitle")}</h2>
          <form onSubmit={check} className="flex flex-wrap items-end gap-3">
            <Input label={t("eve.routeFrom")} value={from} onChange={(event) => setFrom(event.target.value)} placeholder="Jita" required maxLength={40} />
            <Input label={t("eve.routeTo")} value={to} onChange={(event) => setTo(event.target.value)} placeholder="Amarr" required maxLength={40} />
            <div className="flex h-10 items-center gap-2 text-sm text-ink-300">
              <Switch checked={highSec} label={t("eve.routeHighSec")} onChange={setHighSec} />
              {t("eve.routeHighSec")}
            </div>
            <Button type="submit" loading={route.isLoading}>
              {t("eve.routeCheck")}
            </Button>
          </form>
          {route.isError ? <Notice tone="error">{route.error instanceof ApiError ? route.error.message : t("eve.routeFailed")}</Notice> : null}
          {route.data && !route.isError ? (
            <>
              {camped ? (
                <Notice tone="error">{t("eve.routeCamped", { count: route.data.hops.length - 1, systems: camped })}</Notice>
              ) : route.data.live ? (
                <Notice>{t("eve.routeClear", { count: route.data.hops.length - 1 })}</Notice>
              ) : null}
              <div className="flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 text-xs text-ink-500">{t("eve.routeHint")}</p>
                <Button size="sm" variant="secondary" onClick={() => setRoute(null)}>
                  {t("eve.routeStop")}
                </Button>
              </div>
              <ol className="flex flex-col divide-y divide-line rounded-[14px] border border-line-strong bg-base-850 px-4">
                {route.data.hops.map((hop) => (
                  <li key={hop.system} className="py-2 text-sm">
                    <SystemName name={hop.system} value={hop.security} />
                    {hop.gates.map((gate) => (
                      <GateLine key={gate.to} gate={gate} />
                    ))}
                    {hop.kills > 0 && hop.gates.length === 0 ? <p className="text-xs text-ink-500">{t("eve.systemKills", { count: hop.kills })}</p> : null}
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-ink-100">{t("eve.campsTitle")}</h2>
          {camps.isPending ? <Spinner size={20} label={t("eve.campsTitle")} /> : null}
          {camps.isError ? <Notice tone="error">{t("eve.campsFailed")}</Notice> : null}
          {camps.data?.live && camps.data.gates.length === 0 ? <p className="text-sm text-ink-400">{t("eve.campsEmpty")}</p> : null}
          {camps.data && camps.data.gates.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line rounded-[14px] border border-line-strong bg-base-850 px-4">
              {camps.data.gates.map((gate) => (
                <li key={`${gate.system}>${gate.to}`} className="py-2 text-sm">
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
