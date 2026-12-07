import clsx from "clsx";
import { useId } from "react";
import { useT } from "../i18n";
import { addRouteStop, canRemoveRouteStop, MAX_ROUTE_STOPS, removeRouteStop, routeStopLabel, setRouteStop } from "../lib/eve-route";
import { Button } from "../ui/Button";
import { CloseIcon } from "../ui/icons";
import { EveSystemInput } from "./EveSystemInput";

/*
 * O painel sobre o jogo tem 300 px: campos e botões menores, um embaixo do outro. O `!` vence o tamanho padrão do
 * Input e do Button, que vem antes na mesma lista de classes.
 */
const COMPACT_INPUT = "h-8! rounded-md! px-2! text-xs!";
const COMPACT_REMOVE = "size-6! rounded-md!";

/**
 * Os sistemas da rota: origem, paradas e destino, com o autocompletar. Adicionar põe a parada antes do destino; a
 * origem não sai. A interface do eve-gates e o painel da rota usam o mesmo, para não divergirem.
 */
export function EveRouteStops({ stops, onChange, compact = false }: { stops: readonly string[]; onChange: (stops: string[]) => void; compact?: boolean }) {
  const t = useT();
  return (
    <div className={clsx("flex", compact ? "flex-col gap-1.5" : "flex-wrap items-end gap-3")}>
      {stops.map((stop, index) => (
        <EveSystemInput
          key={index}
          label={t(routeStopLabel(index, stops.length))}
          value={stop}
          onChange={(event) => onChange(setRouteStop(stops, index, event.target.value))}
          // Exemplo só na origem e no destino: as paradas ficam sem.
          placeholder={index === 0 ? "Jita" : index === stops.length - 1 ? "Amarr" : undefined}
          containerClassName={compact ? "gap-0.5" : "w-44"}
          className={compact ? COMPACT_INPUT : undefined}
          required
          trailing={
            canRemoveRouteStop(stops, index) ? (
              <Button size="icon" variant="ghost" className={compact ? COMPACT_REMOVE : undefined} aria-label={t("eve.routeRemoveStop", { system: stop })} onClick={() => onChange(removeRouteStop(stops, index))}>
                <CloseIcon size={compact ? 12 : 14} />
              </Button>
            ) : null
          }
        />
      ))}
      {stops.length < MAX_ROUTE_STOPS ? (
        <Button variant="secondary" size={compact ? "sm" : "md"} className={compact ? "self-start" : undefined} onClick={() => onChange(addRouteStop(stops))}>
          {t("eve.routeAddStop")}
        </Button>
      ) : null}
    </div>
  );
}

/** Mais segura ou mais curta. No painel, sem a explicação de cada uma (a interface tem). */
export function EveRouteMode({ highSec, onChange, compact = false }: { highSec: boolean; onChange: (highSec: boolean) => void; compact?: boolean }) {
  const t = useT();
  // Um nome por formulário: o painel e a interface podem estar na mesma página no desenvolvimento.
  const name = useId();
  return (
    <fieldset className={clsx("flex flex-wrap text-ink-200", compact ? "gap-x-4 gap-y-1 text-xs" : "gap-x-6 gap-y-2 text-sm")}>
      <legend className="sr-only">{t("eve.routeMode")}</legend>
      {([true, false] as const).map((safest) => (
        <label key={String(safest)} className={clsx("flex gap-2", compact ? "items-center" : "items-start")}>
          <input type="radio" name={name} checked={highSec === safest} onChange={() => onChange(safest)} className={clsx("accent-brand-500", !compact && "mt-1")} />
          <span>
            {t(safest ? "eve.routeSafest" : "eve.routeShortest")}
            {compact ? null : <span className="block text-xs text-ink-500">{t(safest ? "eve.routeSafestHint" : "eve.routeShortestHint")}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
