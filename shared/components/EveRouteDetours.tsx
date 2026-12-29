import clsx from "clsx";
import { useT } from "../i18n";
import { holeShip } from "../lib/eve-watch";
import { formatRelativeTime } from "../lib/format";
import type { EveGateActivity, EveRouteHole } from "../lib/queries-eve";

/**
 * O que a rota tem de diferente do caminho direto: os camps de que desviou e os wormholes por onde passa, com o que é
 * preciso para entrar neles, e o aviso de que a mais segura saiu do HighSec. Sem nada disso, não mostra nada.
 */
export function EveRouteDetours({
  avoided = [],
  systems,
  outside = 0,
  wormholesDown = false,
  compact = false,
}: {
  avoided?: readonly EveGateActivity[];
  systems: readonly { name: string; wormhole?: EveRouteHole | null }[];
  outside?: number;
  wormholesDown?: boolean;
  compact?: boolean;
}) {
  const t = useT();
  const holes = systems.flatMap(({ name, wormhole }, index) => (wormhole ? [{ from: systems[index - 1]?.name ?? "", to: name, ...wormhole }] : []));
  if (avoided.length === 0 && holes.length === 0 && outside === 0 && !wormholesDown) return null;
  return (
    <div className={clsx("flex flex-col gap-1", !compact && "text-sm")}>
      {outside > 0 ? <p className="font-bold text-warning-400">{t("eve.routeOutside", { count: outside })}</p> : null}
      {avoided.length > 0 ? (
        <p className="font-semibold text-success-400">{t("eve.routeAvoided", { systems: [...new Set(avoided.map((gate) => gate.system))].join(", ") })}</p>
      ) : null}
      {holes.map((hole) => (
        <p key={`${hole.from}>${hole.to}`} className="text-ink-300">
          <span className="font-semibold text-brand-300">
            Wormhole {hole.from} → {hole.to}
          </span>{" "}
          · <span className="font-mono">{hole.signature}</span> · {t("eve.scoutShip", { ship: holeShip(hole.maxShip) })} · {t("eve.mapCloses", { when: formatRelativeTime(hole.expiresAt) })}
        </p>
      ))}
      {wormholesDown ? <p className="text-warning-400">{t("eve.routeWormholesDown")}</p> : null}
    </div>
  );
}
