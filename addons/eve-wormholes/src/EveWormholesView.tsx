import { type FormEvent, useState } from "react";
import { useChannel } from "@shared/host/account";
import { ApiError } from "@shared/host/api";
import { useVoiceConnectionStore } from "@shared/host/voice";
import { useT } from "@shared/i18n";
import { numberFormat } from "@shared/i18n/intl";
import { buildChains, type EveMapNode } from "./eve-map";
import { findWormhole } from "./eve-wormholes";
import { formatRelativeTime } from "@shared/lib/format";
import { type EveMapLink, type EveScoutHole, useChangeEveMap, useEveMap, useEveScout } from "@shared/lib/queries-eve-tools";
import { Button } from "@shared/ui/Button";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";

const MASS = ["eve.massStable", "eve.massReduced", "eve.massCritical"] as const;

/** Wormholes do EVE (ADR 0080): para onde cada código leva e o mapa da sala de voz em que a pessoa está. */
export function EveWormholesView() {
  const t = useT();
  const [code, setCode] = useState("");
  const found = findWormhole(code);
  const channelId = useVoiceConnectionStore((state) => state.target?.channelId ?? null);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-8">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.wormholesTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.wormholesLead")}</p>
          <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-sm text-ink-300">
            <li>{t("eve.wormholesStep1")}</li>
            <li>{t("eve.wormholesStep2")}</li>
            <li>{t("eve.wormholesStep3")}</li>
          </ol>
        </header>
        {/* O mapa da sala é o principal: vem antes da consulta de código. */}
        {channelId ? <RoomMap key={channelId} channelId={channelId} /> : <Notice>{t("eve.mapNeedsRoom")}</Notice>}
        <section className="flex flex-col gap-3">
          <Input label={t("eve.wormholeCode")} value={code} onChange={(event) => setCode(event.target.value)} placeholder={t("eve.example", { value: "H296" })} maxLength={4} containerClassName="w-40" />
          {found ? (
            <p className="text-sm text-ink-200">
              {t("eve.wormholeInfo", { target: found[0], hours: found[1], mass: numberFormat().format(found[2]), jump: numberFormat().format(found[3]) })}
            </p>
          ) : code.trim().toUpperCase() === "K162" ? (
            <p className="text-sm text-ink-400">{t("eve.wormholeExit")}</p>
          ) : code.trim().length === 4 ? (
            <p className="text-sm text-ink-400">{t("eve.wormholeUnknown")}</p>
          ) : null}
        </section>
        <Scout channelId={channelId} />
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

const SPACE: Record<string, string> = { hs: "HighSec", ls: "LowSec", ns: "NullSec" };

/** A maior nave que passa, como o EVE-Scout mede. */
const SHIP: Record<string, string> = { small: "Destroyer", medium: "Battlecruiser", large: "Battleship", xlarge: "Freighter", capital: "Capital" };

/** Os wormholes de Thera e Turnur, que o EVE-Scout mantém mapeados. */
function Scout({ channelId }: { channelId: string | null }) {
  const t = useT();
  const scout = useEveScout();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const shown = (scout.data ?? []).filter((hole) => `${hole.hub} ${hole.system} ${hole.region} ${SPACE[hole.class] ?? hole.class}`.toLowerCase().includes(term));
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.scoutTitle")}</h2>
      <p className="text-sm text-ink-500">
        {t("eve.scoutLead")}{" "}
        <a href="https://www.eve-scout.com" target="_blank" rel="noreferrer" className="font-semibold text-brand-300 hover:underline">
          EVE-Scout
        </a>
      </p>
      <Input label={t("eve.scoutSearch")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("eve.example", { value: "HighSec" })} maxLength={40} containerClassName="w-56" />
      {scout.isError ? <Notice tone="error">{scout.error instanceof ApiError ? scout.error.message : t("eve.scoutFailed")}</Notice> : null}
      {scout.data && shown.length === 0 ? <p className="text-sm text-ink-400">{t("eve.scoutEmpty")}</p> : null}
      {shown.length > 0 ? (
        <ul className="divide-y divide-line rounded-[14px] border border-line-strong bg-base-850 text-sm">
          {shown.map((hole) => (
            <li key={hole.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
              <span className="w-40 font-medium text-ink-100">
                {hole.hub} → {hole.system}
              </span>
              <span className="min-w-0 flex-1 text-ink-400">
                {SPACE[hole.class] ?? hole.class.toUpperCase()} · {hole.region} · {t("eve.scoutShip", { ship: SHIP[hole.maxShip] ?? hole.maxShip })}
              </span>
              <span className="font-mono text-xs text-ink-300">
                {hole.hubSignature} / {hole.signature}
              </span>
              <span className="text-xs text-ink-500">{t("eve.mapCloses", { when: formatRelativeTime(hole.expiresAt) })}</span>
              {channelId ? <AddToMap channelId={channelId} hole={hole} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function AddToMap({ channelId, hole }: { channelId: string; hole: EveScoutHole }) {
  const t = useT();
  const change = useChangeEveMap(channelId);
  const map = useEveMap(channelId).data;
  const there = map?.some((link) => link.from === hole.hub && link.to === hole.system) === true;
  const hours = Math.max(1, Math.round((new Date(hole.expiresAt).getTime() - Date.now()) / 3_600_000));
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={there}
      loading={change.isPending}
      aria-label={`${t("eve.scoutAdd")}: ${hole.hub} → ${hole.system}`}
      onClick={() => change.mutate({ kind: "add", from: hole.hub, to: hole.system, signature: hole.hubSignature, type: hole.type, hours })}
    >
      {change.isError ? t("eve.mapFailed") : t("eve.scoutAdd")}
    </Button>
  );
}

function RoomMap({ channelId }: { channelId: string }) {
  const t = useT();
  const room = useChannel(channelId).data?.name ?? "";
  const map = useEveMap(channelId);
  const change = useChangeEveMap(channelId);
  const [form, setForm] = useState({ from: "", signature: "", type: "", to: "" });
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const kind = findWormhole(form.type);

  function add(event: FormEvent) {
    event.preventDefault();
    // Sem destino digitado, vale a classe que o código diz.
    change.mutate({ kind: "add", ...form, to: form.to.trim() || kind?.[0] || "", hours: kind?.[1] ?? null }, { onSuccess: () => setForm({ from: form.from, signature: "", type: "", to: "" }) });
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-ink-100">{t("eve.mapTitle", { room })}</h2>
      <p className="text-sm text-ink-500">{t("eve.mapLead")}</p>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <Input label={t("eve.routeFrom")} value={form.from} onChange={set("from")} placeholder={t("eve.example", { value: "J123456" })} required maxLength={40} containerClassName="w-36" />
        <Input label={t("eve.mapSignature")} value={form.signature} onChange={set("signature")} placeholder={t("eve.example", { value: "ABC-123" })} maxLength={7} containerClassName="w-28" />
        <Input label={t("eve.wormholeCode")} value={form.type} onChange={set("type")} placeholder={t("eve.example", { value: "H296" })} maxLength={4} containerClassName="w-24" />
        <Input label={t("eve.routeTo")} value={form.to} onChange={set("to")} placeholder={kind?.[0] ?? t("eve.example", { value: "J654321" })} maxLength={40} containerClassName="w-36" />
        <Button type="submit" loading={change.isPending && change.variables?.kind === "add"}>
          {t("eve.mapAdd")}
        </Button>
      </form>
      {change.isError ? <Notice tone="error">{change.error instanceof ApiError ? change.error.message : t("eve.mapFailed")}</Notice> : null}
      {map.isError ? <Notice tone="error">{map.error instanceof ApiError ? map.error.message : t("eve.mapFailed")}</Notice> : null}
      {map.data?.length === 0 ? <p className="text-sm text-ink-400">{t("eve.mapEmpty")}</p> : null}
      {buildChains(map.data ?? []).map((root, index) => (
        <div key={index} className="rounded-[14px] border border-line-strong bg-base-850 px-4 py-3 text-sm">
          <Chain node={root} onChange={change.mutate} />
        </div>
      ))}
    </section>
  );
}

function Chain({ node, onChange }: { node: EveMapNode; onChange: ReturnType<typeof useChangeEveMap>["mutate"] }) {
  return (
    <>
      <p className="font-semibold text-ink-100">{node.system || "?"}</p>
      {node.exits.length > 0 ? (
        <ul className="ml-2 flex flex-col gap-2 border-l border-line pt-2 pl-4">
          {node.exits.map(({ link, node: next }) => (
            <li key={link.id}>
              <Hole link={link} onChange={onChange} />
              <Chain node={next} onChange={onChange} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function Hole({ link, onChange }: { link: EveMapLink; onChange: ReturnType<typeof useChangeEveMap>["mutate"] }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
      <span className="font-mono text-ink-300">{[link.signature, link.type].filter(Boolean).join(" · ") || "—"}</span>
      <span>{t("eve.mapCloses", { when: formatRelativeTime(link.expiresAt) })}</span>
      <button
        type="button"
        title={t("eve.massChange")}
        onClick={() => onChange({ kind: "update", id: link.id, mass: (link.mass + 1) % 3 })}
        className={link.mass === 2 ? "font-semibold text-danger-400 hover:underline" : link.mass === 1 ? "text-accent-300 hover:underline" : "hover:underline"}
      >
        {t(MASS[link.mass] ?? MASS[0])}
      </button>
      <button type="button" onClick={() => onChange({ kind: "update", id: link.id, endOfLife: true })} className="hover:underline">
        {t("eve.mapEndOfLife")}
      </button>
      <button type="button" onClick={() => onChange({ kind: "remove", id: link.id })} className="text-danger-400 hover:underline" aria-label={t("eve.mapRemove", { from: link.from, to: link.to || "?" })}>
        {t("eve.remove")}
      </button>
    </div>
  );
}
