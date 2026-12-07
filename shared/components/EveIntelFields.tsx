import clsx from "clsx";
import { type ReactNode, useState } from "react";
import { desktopPermission, requestDesktopPermission } from "../host/notify";
import { useT } from "../i18n";
import { intelChannelChoices, muteIntelSystem, toggleIntelChannel, useEveIntel } from "../lib/eve-intel";
import { Button } from "../ui/Button";
import { CloseIcon } from "../ui/icons";
import { ToggleRow } from "../ui/ToggleRow";
import { EveSystemInput } from "./EveSystemInput";

/*
 * Os ajustes dos alertas de intel, iguais na interface e no painel sobre o jogo: os dois mexem no mesmo store
 * (useEveIntel, salvo no PC), e a página de fundo relê na hora. No painel (`compact`), campos e botões menores, um
 * embaixo do outro, e sem as explicações longas, que ficam na interface.
 */

/** Como no painel da rota: o `!` vence o tamanho padrão do Input e do Button, que vem antes na lista de classes. */
const COMPACT_INPUT = "h-8! rounded-md! px-2! text-xs!";

/** O título de cada parte: na interface, o de seção; no painel, uma linha pequena. */
function FieldTitle({ compact, children }: { compact: boolean; children: ReactNode }) {
  return compact ? <p className="font-semibold text-ink-300">{children}</p> : <h2 className="text-base font-semibold text-ink-100">{children}</h2>;
}

/** Os canais de intel lidos: os com log recente e os já escolhidos. `available` vem da página de fundo, que lê os logs. */
export function EveIntelChannels({ available, compact = false }: { available: readonly string[]; compact?: boolean }) {
  const t = useT();
  const channels = useEveIntel((state) => state.channels);
  const configure = useEveIntel((state) => state.configure);
  const choices = intelChannelChoices(available, channels);

  function toggle(channel: string) {
    // O primeiro canal é a hora de pedir a notificação: antes, não haveria o que avisar.
    if (desktopPermission() === "default") void requestDesktopPermission();
    configure({ channels: toggleIntelChannel(channels, channel) });
  }

  return (
    <section className={clsx("flex flex-col", compact ? "gap-1" : "gap-3")}>
      <FieldTitle compact={compact}>{t("eve.intelChannels")}</FieldTitle>
      {choices.length === 0 ? <p className={compact ? "text-ink-400" : "text-sm text-ink-400"}>{t("eve.intelChannelsEmpty")}</p> : null}
      <div className={clsx("flex flex-wrap", compact ? "gap-1" : "gap-2")}>
        {choices.map((channel) => (
          <Button
            key={channel}
            size="sm"
            variant={channels.includes(channel) ? "primary" : "secondary"}
            aria-pressed={channels.includes(channel)}
            className={compact ? "h-6! px-2!" : undefined}
            onClick={() => toggle(channel)}
          >
            {channel}
          </Button>
        ))}
      </div>
    </section>
  );
}

/**
 * Onde a pessoa está e até quantos saltos avisar. Com o Local gravado pelo jogo, só mostra o sistema; sem ele, o campo
 * para digitar. `system` vem da página de fundo; `children` fica embaixo (a interface põe o erro dos vizinhos).
 */
export function EveIntelWhere({ system, compact = false, children }: { system: string | null; compact?: boolean; children?: ReactNode }) {
  const t = useT();
  const manualSystem = useEveIntel((state) => state.manualSystem);
  const maxJumps = useEveIntel((state) => state.maxJumps);
  const configure = useEveIntel((state) => state.configure);
  const [typed, setTyped] = useState(manualSystem);
  return (
    <section className={clsx("flex flex-col", compact ? "gap-1" : "gap-3")}>
      <FieldTitle compact={compact}>{t("eve.intelWhere")}</FieldTitle>
      {system ? (
        <p className={compact ? "text-ink-200" : "text-sm text-ink-200"}>{t(compact ? "eve.intelSystemShort" : "eve.intelSystem", { system })}</p>
      ) : (
        <form
          className={clsx("flex", compact ? "items-end gap-1.5" : "flex-wrap items-end gap-3")}
          onSubmit={(event) => {
            event.preventDefault();
            configure({ manualSystem: typed.trim() });
          }}
        >
          <EveSystemInput
            label={t("eve.intelManual")}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Jita"
            containerClassName={compact ? "min-w-0 flex-1 gap-0.5" : undefined}
            className={compact ? COMPACT_INPUT : undefined}
          />
          <Button type="submit" variant="secondary" size={compact ? "sm" : "md"}>
            {t("eve.intelUse")}
          </Button>
        </form>
      )}
      {children}
      <label className={clsx("flex items-center text-ink-300", compact ? "gap-2" : "gap-3 text-sm")}>
        <span className={compact ? "shrink-0" : undefined}>{t("eve.intelJumps", { count: maxJumps })}</span>
        <input
          type="range"
          min={0}
          max={10}
          value={maxJumps}
          onChange={(event) => configure({ maxJumps: Number(event.target.value) })}
          className={clsx("accent-brand-500", compact ? "min-w-0 flex-1" : "w-48")}
        />
      </label>
    </section>
  );
}

/** Os sistemas que avisam sem som: silenciar pelo nome e voltar o som num clique. */
export function EveIntelMuted({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const muted = useEveIntel((state) => state.muted);
  const configure = useEveIntel((state) => state.configure);
  const [quiet, setQuiet] = useState("");
  return (
    <section className={clsx("flex flex-col", compact ? "gap-1" : "gap-3")}>
      <FieldTitle compact={compact}>{t("eve.intelMuted")}</FieldTitle>
      {compact ? null : <p className="text-sm text-ink-500">{t("eve.intelMutedLead")}</p>}
      <form
        className={clsx("flex", compact ? "items-end gap-1.5" : "flex-wrap items-end gap-3")}
        onSubmit={(event) => {
          event.preventDefault();
          configure({ muted: muteIntelSystem(muted, quiet) });
          setQuiet("");
        }}
      >
        <EveSystemInput
          label={t("eve.intelMutedSystem")}
          value={quiet}
          onChange={(event) => setQuiet(event.target.value)}
          placeholder="Jita"
          containerClassName={compact ? "min-w-0 flex-1 gap-0.5" : undefined}
          className={compact ? COMPACT_INPUT : undefined}
        />
        <Button type="submit" variant="secondary" size={compact ? "sm" : "md"}>
          {t("eve.intelMute")}
        </Button>
      </form>
      {muted.length > 0 ? (
        <div className={clsx("flex flex-wrap", compact ? "gap-1" : "gap-2")}>
          {muted.map((name) => (
            <Button
              key={name}
              size="sm"
              variant="secondary"
              aria-label={t("eve.intelUnmute", { system: name })}
              title={t("eve.intelUnmute", { system: name })}
              className={compact ? "h-6! px-2!" : undefined}
              onClick={() => configure({ muted: muted.filter((other) => other !== name) })}
            >
              {name} <CloseIcon size={12} />
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Os avisos da própria nave, pelo log do jogo: ataque e asteroide esgotado. Na interface, as linhas com explicação;
 * no painel, caixas de marcar.
 */
export function EveIntelShipAlerts({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const attacked = useEveIntel((state) => state.attacked);
  const depleted = useEveIntel((state) => state.depleted);
  const configure = useEveIntel((state) => state.configure);
  if (!compact) {
    return (
      <>
        <ToggleRow label={t("eve.attackedToggle")} description={t("eve.attackedDescription")} checked={attacked} onChange={(next) => configure({ attacked: next })} />
        <ToggleRow label={t("eve.depletedToggle")} description={t("eve.depletedDescription")} checked={depleted} onChange={(next) => configure({ depleted: next })} />
      </>
    );
  }
  return (
    <fieldset className="flex flex-col gap-1 text-ink-200">
      <legend className="sr-only">{t("eve.fleetTitle")}</legend>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={attacked} onChange={(event) => configure({ attacked: event.target.checked })} className="accent-brand-500" />
        {t("eve.attackedToggle")}
      </label>
      <label className="flex items-center gap-2" title={t("eve.depletedDescription")}>
        <input type="checkbox" checked={depleted} onChange={(event) => configure({ depleted: event.target.checked })} className="accent-brand-500" />
        {t("eve.depletedToggle")}
      </label>
    </fieldset>
  );
}
