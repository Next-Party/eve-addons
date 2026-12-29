import clsx from "clsx";
import { type KeyboardEvent, useId, useState } from "react";
import { useT } from "../i18n";
import { addAvoided, addRouteStop, canRemoveRouteStop, MAX_AVOIDED, MAX_ROUTE_STOPS, removeRouteStop, routeStopLabel, setRouteStop } from "../lib/eve-route";
import type { EveRouteOptions } from "../lib/queries-eve";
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

/**
 * O que a rota evita e usa: camps, wormholes de Thera e Turnur e a lista de sistemas a evitar. Enter ou sair do campo põe
 * o sistema na lista, para ninguém checar a rota com um nome digitado e esquecido.
 */
export function EveRouteChoices({ options, onChange, compact = false }: { options: EveRouteOptions; onChange: (options: EveRouteOptions) => void; compact?: boolean }) {
  const t = useT();
  const [typed, setTyped] = useState("");

  function add() {
    if (!typed.trim()) return;
    onChange({ ...options, avoid: addAvoided(options.avoid, typed) });
    setTyped("");
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter" || !typed.trim()) return;
    // Senão o Enter mandaria o formulário.
    event.preventDefault();
    add();
  }

  return (
    <div className={clsx("flex flex-col text-ink-200", compact ? "gap-1.5 text-xs" : "gap-3 text-sm")}>
      {(
        [
          ["avoidCamps", "eve.routeAvoidCamps", "eve.routeAvoidCampsHint"],
          ["wormholes", "eve.routeWormholes", "eve.routeWormholesHint"],
        ] as const
      ).map(([key, label, hint]) => (
        <label key={key} className={clsx("flex gap-2", compact ? "items-center" : "items-start")}>
          <input type="checkbox" checked={options[key]} onChange={(event) => onChange({ ...options, [key]: event.target.checked })} className={clsx("accent-brand-500", !compact && "mt-1")} />
          <span>
            {t(label)}
            {compact ? null : <span className="block text-xs text-ink-500">{t(hint)}</span>}
          </span>
        </label>
      ))}
      {options.avoid.length < MAX_AVOIDED ? (
        <EveSystemInput
          label={t("eve.routeAvoid")}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={add}
          placeholder="Uedama"
          containerClassName={compact ? "gap-0.5" : "w-44"}
          className={compact ? COMPACT_INPUT : undefined}
        />
      ) : null}
      {options.avoid.length > 0 ? (
        <ul aria-label={t("eve.routeAvoid")} className="flex flex-wrap gap-1.5">
          {options.avoid.map((system) => (
            <li key={system} className="flex items-center gap-1 rounded-md border border-line bg-base-850 py-0.5 pr-0.5 pl-2 text-xs">
              {system}
              <Button
                size="icon"
                variant="ghost"
                className={COMPACT_REMOVE}
                aria-label={t("eve.routeAvoidRemove", { system })}
                onClick={() => onChange({ ...options, avoid: options.avoid.filter((item) => item !== system) })}
              >
                <CloseIcon size={12} />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
