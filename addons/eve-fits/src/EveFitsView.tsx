import { type ChangeEvent, type FormEvent, Fragment, useRef, useState } from "react";
import { useCommunities } from "@shared/host/account";
import { ApiError } from "@shared/host/api";
import { useT } from "@shared/i18n";
import { groupFits, nameFit, searchFits } from "./eve-fit";
import { type FitText, fitsToXml, readFitsFile, splitEft } from "./eve-fit-file";
import { useAddEveFit, useEveFits, useEveTypes, useMoveEveFit, useRemoveEveFit } from "@shared/lib/queries-eve-tools";
import { Avatar } from "@shared/ui/Avatar";
import { Button } from "@shared/ui/Button";
import { ConfirmDialog } from "@shared/ui/ConfirmDialog";
import { Input } from "@shared/ui/Input";
import { Notice } from "@shared/ui/Notice";
import { copyText } from "@shared/lib/copy-text";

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
  const move = useMoveEveFit(communityId);
  const remove = useRemoveEveFit(communityId);
  const [eft, setEft] = useState("");
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  // A colagem só abre quando a pessoa vai guardar: a lista e a busca vêm primeiro.
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const shown = searchFits(fits.data ?? [], search);
  const folders = groupFits(fits.data ?? []).flatMap(([group]) => (group ? [group] : []));
  const failure = add.error ?? move.error ?? remove.error ?? fits.error;
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);

  /** Guarda as builds uma a uma, no grupo escolhido; para na primeira recusa (o erro aparece embaixo). */
  async function saveAll(list: readonly FitText[], group: string): Promise<number> {
    let saved = 0;
    setImporting(true);
    try {
      for (const fit of list) {
        await add.mutateAsync({ eft: fit.eft, folder: group });
        saved++;
      }
    } catch {
      // O erro da mutação já aparece no aviso.
    } finally {
      setImporting(false);
    }
    return saved;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const done = () => {
      setAdding(false);
      setEft("");
      setName("");
    };
    // Várias builds coladas de uma vez: cada uma com o nome dela.
    const many = splitEft(eft);
    if (many.length > 1) {
      void saveAll(many, folder).then((count) => {
        setImported(count);
        if (count === many.length) done();
      });
      return;
    }
    add.mutate({ eft: nameFit(eft, name), folder }, { onSuccess: done });
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    const list = readFitsFile(await chosen.text());
    setImported(list.length === 0 ? 0 : await saveAll(list, ""));
  }

  function exportFile() {
    const list = fits.data ?? [];
    const url = URL.createObjectURL(new Blob([fitsToXml(list)], { type: "application/xml" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fittings.xml";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      {adding ? null : (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setAdding(true)}>{t("eve.fitsAdd")}</Button>
            <Button variant="secondary" loading={importing} onClick={() => file.current?.click()}>
              {t("eve.fitsImportFile")}
            </Button>
            <Button variant="secondary" disabled={!fits.data?.length} onClick={exportFile}>
              {t("eve.fitsExportFile")}
            </Button>
            <input ref={file} type="file" accept=".xml,.txt,text/xml,text/plain" className="hidden" onChange={(event) => void importFile(event)} />
          </div>
          <p className="text-xs text-ink-500">{t("eve.fitsFileHint")}</p>
        </div>
      )}
      {imported !== null ? (
        <Notice tone={imported > 0 ? "info" : "error"}>{imported > 0 ? t("eve.fitsImported", { count: imported }) : t("eve.fitsImportNone")}</Notice>
      ) : null}
      <form onSubmit={submit} className={adding ? "flex flex-col items-start gap-3" : "hidden"}>
        <textarea
          aria-label={t("eve.fitsPaste")}
          placeholder={"[Rifter, PvP]\n…"}
          value={eft}
          onChange={(event) => setEft(event.target.value)}
          rows={5}
          maxLength={64000}
          required
          className="w-full rounded-[10px] border border-line-strong bg-base-900 px-3 py-2 font-mono text-xs text-ink-100 placeholder:text-ink-600"
        />
        <div className="flex flex-wrap items-end gap-3">
          <Input label={t("eve.fitsName")} value={name} onChange={(event) => setName(event.target.value)} maxLength={100} containerClassName="w-72" />
          <Input label={t("eve.fitsFolder")} list="eve-fit-folders" value={folder} onChange={(event) => setFolder(event.target.value)} maxLength={60} containerClassName="w-56" />
          <datalist id="eve-fit-folders">
            {folders.map((group) => (
              <option key={group} value={group} />
            ))}
          </datalist>
          <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
            {t("eve.routePanelCancel")}
          </Button>
          <Button type="submit" loading={add.isPending}>
            {t("eve.fitsAdd")}
          </Button>
        </div>
      </form>
      {failure ? <Notice tone="error">{failure instanceof ApiError ? failure.message : t("eve.fitsFailed")}</Notice> : null}
      <Input label={t("eve.fitsSearch")} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} />
      {fits.isSuccess && shown.length === 0 ? <p className="text-sm text-ink-400">{t("eve.fitsEmpty")}</p> : null}
      {groupFits(shown).map(([group, members]) => (
        <Fragment key={group}>
          {folders.length > 0 ? <h2 className="text-sm font-semibold text-ink-100">{group || t("eve.fitsNoFolder")}</h2> : null}
          <ul className="flex flex-col gap-2">
            {members.map((fit) => (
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
                    onClick={() => void copyText(fit.eft).then(() => setCopied(fit.id), () => setCopied(null))}
                  >
                    {t(copied === fit.id ? "eve.fitsCopied" : "eve.fitsCopy")}
                  </Button>
                  {fit.canDelete ? (
                    <Button size="sm" variant="ghost" aria-label={t("eve.removeLabel", { name: fit.name })} loading={remove.isPending && remove.variables === fit.id} onClick={() => setRemoving({ id: fit.id, name: fit.name })}>
                      {t("eve.remove")}
                    </Button>
                  ) : null}
                </div>
                <details className="mt-2 text-xs text-ink-400">
                  <summary className="cursor-pointer">{t("eve.fitsShow")}</summary>
                  <pre className="mt-2 overflow-x-auto font-mono whitespace-pre-wrap">{fit.eft}</pre>
                  {fit.canDelete ? (
                    <form
                      className="mt-3 flex flex-wrap items-end gap-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        move.mutate({ id: fit.id, folder: String(new FormData(event.currentTarget).get("folder")) });
                      }}
                    >
                      <Input label={t("eve.fitsFolder")} name="folder" list="eve-fit-folders" defaultValue={fit.folder} maxLength={60} containerClassName="w-56" />
                      <Button type="submit" size="sm" variant="secondary" loading={move.isPending && move.variables.id === fit.id}>
                        {t("eve.fitsMove")}
                      </Button>
                    </form>
                  ) : null}
                </details>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
      <ConfirmDialog
        open={removing !== null}
        title={removing ? t("eve.removeLabel", { name: removing.name }) : ""}
        description={t("eve.fitsRemoveConfirm")}
        confirmLabel={t("eve.remove")}
        pending={remove.isPending}
        onConfirm={() => {
          if (removing) remove.mutate(removing.id, { onSettled: () => setRemoving(null) });
        }}
        onClose={() => setRemoving(null)}
      />
    </>
  );
}
