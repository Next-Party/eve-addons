import { PanelBody } from "@shared/components/PanelBody";
import { PanelForm } from "@shared/components/PanelForm";
import { useCommunities } from "@shared/host/account";
import { ApiError } from "@shared/host/api";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { useT } from "@shared/i18n";
import { sendTo, useFromBackground } from "@shared/lib/page-messages";
import { isPreview, usePanelClose, usePanelOption, useShowRows } from "@shared/lib/panel";
import { eveSampleFits } from "@shared/lib/panel-sample";
import { type EveFit, useAddEveFit, useEveFits, useEveTypes } from "@shared/lib/queries-eve-tools";
import { Avatar } from "@shared/ui/Avatar";
import { Button } from "@shared/ui/Button";
import { Input } from "@shared/ui/Input";
import { Fragment, type KeyboardEvent, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import { groupFits, nameFit, searchFits, startingList } from "./eve-fit";
import { FITS_CLOSE, FITS_OPEN, FITS_PINNED } from "./FitsWatch";
import { copyText } from "@shared/lib/copy-text";

/** Os campos no tamanho do painel, como os da rota. */
const COMPACT_INPUT = "h-8! rounded-md! px-2! text-xs!";
/** O último servidor escolhido no painel: com a opção "do servidor", ele abre ali de novo. */
const LAST_LIST = "eve-fits.panel-list";
/** O "Copiada" fica à vista um instante antes de fechar, para a pessoa saber que deu certo. */
const CLOSE_AFTER_COPY_MS = 600;

function readLastList(): string | null {
  try {
    return localStorage.getItem(LAST_LIST);
  } catch {
    return null;
  }
}

function saveLastList(communityId: string): void {
  try {
    if (communityId) localStorage.setItem(LAST_LIST, communityId);
  } catch {
    // Sem armazenamento, o painel só volta a abrir na lista padrão.
  }
}

const close = () => sendTo("background", { type: FITS_CLOSE });

/**
 * As builds sobre o jogo: procurar, ver, copiar para importar no jogo e guardar uma nova, sem trocar de janela. Fica
 * fechado (vazio, e o motor esconde) até o atalho; voltar ao jogo fecha, como o mercado. Com "Sempre à mostra", ou num
 * app sem o atalho, fica fixo na tela como os outros painéis.
 */
export function FitsPanel() {
  const preview = useMemo(isPreview, []);
  const always = usePanelOption("always", false);
  const pinned = useFromBackground(FITS_PINNED, false) || always;
  const open = useFromBackground(FITS_OPEN, false);
  if (preview) return <FitsCard preview pinned={false} />;
  // Aberto pelo atalho ganha o mouse e o teclado; fixo, não (o clique num campo pede o teclado).
  return open || pinned ? <FitsCard preview={false} pinned={pinned && !open} /> : null;
}

function FitsCard({ preview, pinned }: { preview: boolean; pinned: boolean }) {
  const t = useT();
  const communities = useCommunities().data;
  // Opções do painel no cartão do overlay.
  const listChoice = usePanelOption<string>("list", "mine");
  const limit = usePanelOption("count", 8);
  const closeOnCopy = usePanelOption("close-on-copy", true);
  // A lista nasce da opção e depois é da pessoa: mudar a opção com o painel aberto não troca a lista na cara dela.
  const [communityId, setCommunityId] = useState(() => (preview ? "" : startingList(listChoice, readLastList(), communities ?? [])));
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  // Aberto pelo atalho: o X no cabeçalho do card fecha. Fixo na tela, não há o que fechar.
  usePanelClose(close, !preview && !pinned);

  // Aberto pelo atalho, a pessoa ainda está no jogo: o painel pega o mouse e o teclado e põe o foco na busca. Devolve ao
  // fechar; a janela perder o foco (voltou ao jogo) fecha.
  useEffect(() => {
    if (preview || pinned) return;
    desktopOverlayInteract(true);
    const focusSearch = () => {
      if (document.activeElement === document.body || document.activeElement === null) searchField.current?.focus();
    };
    focusSearch();
    // O foco só pega depois que o host deixa a janela tê-lo: tenta de novo quando ela ganhar.
    window.addEventListener("focus", focusSearch);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("focus", focusSearch);
      window.removeEventListener("blur", close);
      desktopOverlayInteract(false);
    };
  }, [preview, pinned]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    // Esc primeiro sai da colagem; de novo, fecha o painel.
    if (adding) setAdding(false);
    else if (!pinned) close();
  }

  return (
    <div onKeyDown={onKeyDown}>
      <PanelBody label={t("eve.hudFits")} className="gap-1.5">
        <div className="flex items-center gap-2">
          <select
            aria-label={t("eve.fitsCommunity")}
            value={communityId}
            disabled={preview}
            onChange={(event) => {
              setCommunityId(event.target.value);
              saveLastList(event.target.value);
              setAdding(false);
            }}
            className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-base-950 px-2 text-xs text-ink-100 outline-none focus:border-brand-500"
          >
            <option value="">{t("eve.fitsMine")}</option>
            {communities?.map((community) => (
              <option key={community.id} value={community.id}>
                {community.name}
              </option>
            ))}
          </select>
        </div>
        {preview ? (
          <FitResults fits={eveSampleFits(Date.now())} search={search} limit={limit} withAuthor closeOnCopy={false} searchField={searchField} onSearch={setSearch} />
        ) : (
          <LiveFits key={communityId} communityId={communityId} search={search} limit={limit} closeOnCopy={closeOnCopy} adding={adding} onAdding={setAdding} searchField={searchField} onSearch={setSearch} />
        )}
      </PanelBody>
    </div>
  );
}

interface ResultsProps {
  search: string;
  limit: number;
  closeOnCopy: boolean;
  searchField: RefObject<HTMLInputElement | null>;
  onSearch: (search: string) => void;
}

/** As builds de verdade da lista escolhida, com o botão de guardar uma nova. */
function LiveFits({ communityId, adding, onAdding, ...props }: ResultsProps & { communityId: string; adding: boolean; onAdding: (adding: boolean) => void }) {
  const t = useT();
  const fits = useEveFits(communityId);
  const folders = groupFits(fits.data ?? []).flatMap(([group]) => (group ? [group] : []));
  if (adding) return <AddFit communityId={communityId} folders={folders} onDone={() => onAdding(false)} />;
  return (
    <>
      {fits.error ? <p className="text-danger-400">{fits.error instanceof ApiError ? fits.error.message : t("eve.fitsFailed")}</p> : null}
      <FitResults {...props} fits={fits.data ?? []} loaded={fits.isSuccess} withAuthor={communityId !== ""} />
      {/* Guardar vem depois da lista: abrir o painel é quase sempre para copiar uma build. */}
      <button type="button" onClick={() => onAdding(true)} className="self-start font-semibold text-brand-300 hover:underline">
        {t("eve.fitsAdd")}
      </button>
    </>
  );
}

/** O máximo de "Builds visíveis" no manifesto: lá ele é "Todas". */
const FITS_ALL = 30;

/** A busca e a lista, por grupo como na interface, até o limite da opção. */
function FitResults({
  fits,
  search,
  limit,
  withAuthor,
  closeOnCopy,
  searchField,
  onSearch,
  loaded = true,
}: ResultsProps & { fits: readonly EveFit[]; withAuthor: boolean; loaded?: boolean }) {
  const t = useT();
  const types = useEveTypes().data;
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const found = searchFits(fits, search);
  // "Builds visíveis": quantas aparecem de uma vez; o resto rola. No máximo ("Todas"), não limita.
  const grouped = groupFits(found);
  const box = useRef<HTMLDivElement>(null);
  useShowRows(box, limit >= FITS_ALL ? 0 : limit, [found], "li");
  const hasFolders = grouped.some(([group]) => group !== "");

  // A área de transferência aceita a escrita logo depois do clique da pessoa; o jogo importa de lá.
  function copy(fit: EveFit) {
    copyText(fit.eft).then(
      () => {
        setCopied(fit.id);
        setCopyFailed(false);
        if (closeOnCopy) timer.current = setTimeout(close, CLOSE_AFTER_COPY_MS);
      },
      () => {
        setCopied(null);
        setCopyFailed(true);
      },
    );
  }

  return (
    <>
      <Input ref={searchField} aria-label={t("eve.fitsSearch")} placeholder={t("eve.fitsSearch")} value={search} onChange={(event) => onSearch(event.target.value)} maxLength={80} className={COMPACT_INPUT} />
      {copyFailed ? <p className="text-danger-400">{t("eve.fitsPanelCopyFailed")}</p> : null}
      {loaded && found.length === 0 ? <p className="text-ink-400">{t("eve.fitsEmpty")}</p> : null}
      <div ref={box}>
        {grouped.map(([group, members]) => (
          <Fragment key={group}>
            {hasFolders ? <p className="mt-1 font-semibold text-ink-300">{group || t("eve.fitsNoFolder")}</p> : null}
            <ul className="flex flex-col divide-y divide-line">
              {members.map((fit) => (
                <li key={fit.id} className="flex flex-col gap-1 py-1">
                  <div className="flex items-center gap-2">
                    <Avatar name={fit.ship} src={types?.[fit.ship] ? `https://images.evetech.net/types/${types[fit.ship]}/icon?size=32` : null} id={fit.ship} size={24} shape="square" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink-100">{fit.name}</p>
                      <p className="truncate text-ink-500">{withAuthor && fit.author ? `${fit.ship} · ${fit.author}` : fit.ship}</p>
                    </div>
                    <button type="button" aria-expanded={open === fit.id} onClick={() => setOpen(open === fit.id ? null : fit.id)} className="text-ink-400 hover:text-ink-100">
                      {t(open === fit.id ? "eve.fitsPanelHide" : "eve.fitsShow")}
                    </button>
                    <Button size="sm" variant="secondary" className="h-7! px-2!" onClick={() => copy(fit)}>
                      {t(copied === fit.id ? "eve.fitsCopied" : "eve.fitsCopy")}
                    </Button>
                  </div>
                  {open === fit.id ? <pre className="max-h-48 overflow-y-auto font-mono whitespace-pre-wrap text-ink-300 select-text">{fit.eft}</pre> : null}
                </li>
              ))}
            </ul>
          </Fragment>
        ))}
      </div>
    </>
  );
}

/** Guardar uma build colando o texto copiado no jogo, na lista escolhida, como na interface. */
function AddFit({ communityId, folders, onDone }: { communityId: string; folders: string[]; onDone: () => void }) {
  const t = useT();
  const add = useAddEveFit(communityId);
  const [eft, setEft] = useState("");
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const foldersId = useId();
  // O painel já tem o teclado (pegou ao abrir): o foco vai direto para a colagem.
  useEffect(() => area.current?.focus(), []);

  function submit() {
    add.mutate({ eft: nameFit(eft, name), folder }, { onSuccess: onDone });
  }

  return (
    <PanelForm onSubmit={submit} className="flex flex-col gap-1.5">
      <textarea
        ref={area}
        aria-label={t("eve.fitsPaste")}
        placeholder={"[Rifter, PvP]\n…"}
        value={eft}
        onChange={(event) => setEft(event.target.value)}
        rows={5}
        maxLength={8000}
        required
        className="w-full rounded-md border border-line-strong bg-base-950 px-2 py-1 font-mono text-xs text-ink-100 placeholder:text-ink-600 select-text"
      />
      <Input label={t("eve.fitsName")} value={name} onChange={(event) => setName(event.target.value)} maxLength={100} containerClassName="gap-0.5" className={COMPACT_INPUT} />
      <Input label={t("eve.fitsFolder")} list={foldersId} value={folder} onChange={(event) => setFolder(event.target.value)} maxLength={60} containerClassName="gap-0.5" className={COMPACT_INPUT} />
      <datalist id={foldersId}>
        {folders.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
      {add.error ? <p className="text-danger-400">{add.error instanceof ApiError ? add.error.message : t("eve.fitsFailed")}</p> : null}
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded px-2 py-1 text-xs text-ink-400 hover:text-ink-100">
          {t("eve.routePanelCancel")}
        </button>
        <Button type="submit" size="sm" loading={add.isPending}>
          {t("eve.fitsAdd")}
        </Button>
      </div>
    </PanelForm>
  );
}
