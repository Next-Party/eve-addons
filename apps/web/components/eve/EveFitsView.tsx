"use client";

import { type FormEvent, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useCommunities } from "@/lib/queries";
import { useAddEveFit, useEveFits, useEveTypes, useRemoveEveFit } from "@/lib/queries-eve-tools";

/** Builds do EVE (ADR 0080): cola e copia no formato do próprio jogo (EFT). As pessoais, ou as de um servidor. */
export function EveFitsView() {
  const t = useT();
  const communities = useCommunities();
  // Vazio: as builds pessoais.
  const [communityId, setCommunityId] = useState("");

  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header>
          <h1 className="font-display text-xl font-bold text-ink-100">{t("eve.fitsTitle")}</h1>
          <p className="mt-1 text-sm text-ink-500">{t("eve.fitsLead")}</p>
        </header>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-ink-300">
          {t("eve.fitsCommunity")}
          <select
            value={communityId}
            onChange={(event) => setCommunityId(event.target.value)}
            className="h-9 max-w-sm rounded-lg border border-line-strong bg-base-950 px-3 text-sm font-normal text-ink-100 outline-none focus:border-brand-500"
          >
            <option value="">{t("eve.fitsMine")}</option>
            {communities.data?.map((community) => (
              <option key={community.id} value={community.id}>
                {community.name}
              </option>
            ))}
          </select>
        </label>
        <FitList key={communityId} communityId={communityId} />
        <p className="text-xs text-ink-600">{t("eve.credit")}</p>
      </div>
    </main>
  );
}

function FitList({ communityId }: { communityId: string }) {
  const t = useT();
  const fits = useEveFits(communityId);
  const types = useEveTypes().data;
  const add = useAddEveFit(communityId);
  const remove = useRemoveEveFit(communityId);
  const [eft, setEft] = useState("");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const term = search.trim().toLowerCase();
  const shown = (fits.data ?? []).filter((fit) => `${fit.ship} ${fit.name} ${fit.author}`.toLowerCase().includes(term));
  const failure = add.error ?? remove.error ?? fits.error;

  function submit(event: FormEvent) {
    event.preventDefault();
    add.mutate(eft, { onSuccess: () => setEft("") });
  }

  return (
    <>
      <form onSubmit={submit} className="flex flex-col items-start gap-3">
        <textarea
          aria-label={t("eve.fitsPaste")}
          placeholder={"[Rifter, PvP]\n…"}
          value={eft}
          onChange={(event) => setEft(event.target.value)}
          rows={5}
          maxLength={8000}
          required
          className="w-full rounded-[10px] border border-line-strong bg-base-900 px-3 py-2 font-mono text-xs text-ink-100 placeholder:text-ink-600"
        />
        <Button type="submit" loading={add.isPending}>
          {t("eve.fitsAdd")}
        </Button>
      </form>
      {failure ? <Notice tone="error">{failure instanceof ApiError ? failure.message : t("eve.fitsFailed")}</Notice> : null}
      <Input label={t("eve.fitsSearch")} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} />
      {fits.isSuccess && shown.length === 0 ? <p className="text-sm text-ink-400">{t("eve.fitsEmpty")}</p> : null}
      <ul className="flex flex-col gap-2">
        {shown.map((fit) => (
          <li key={fit.id} className="rounded-[14px] border border-line-strong bg-base-850 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name={fit.ship} src={types?.[fit.ship] ? `https://images.evetech.net/types/${types[fit.ship]}/icon?size=64` : null} id={fit.ship} size={36} shape="square" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-100">{fit.name}</p>
                <p className="truncate text-xs text-ink-500">
                  {communityId ? `${fit.ship} · ${fit.author}` : fit.ship}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void navigator.clipboard.writeText(fit.eft).then(() => setCopied(fit.id), () => setCopied(null))}
              >
                {t(copied === fit.id ? "eve.fitsCopied" : "eve.fitsCopy")}
              </Button>
              {fit.canDelete ? (
                <Button size="sm" variant="ghost" aria-label={t("eve.removeLabel", { name: fit.name })} loading={remove.isPending && remove.variables === fit.id} onClick={() => remove.mutate(fit.id)}>
                  {t("eve.remove")}
                </Button>
              ) : null}
            </div>
            <details className="mt-2 text-xs text-ink-400">
              <summary className="cursor-pointer">{t("eve.fitsShow")}</summary>
              <pre className="mt-2 overflow-x-auto font-mono whitespace-pre-wrap">{fit.eft}</pre>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
