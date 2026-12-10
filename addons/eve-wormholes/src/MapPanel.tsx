import { PanelBody } from "@shared/components/PanelBody";
import { PanelForm } from "@shared/components/PanelForm";
import { ApiError } from "@shared/host/api";
import { desktopOverlayInteract } from "@shared/host/desktop";
import { useVoiceConnectionStore } from "@shared/host/voice";
import { useT } from "@shared/i18n";
import { formatRelativeTime } from "@shared/lib/format";
import { useMessages } from "@shared/lib/page-messages";
import { isPreview, usePanelOption } from "@shared/lib/panel";
import { eveSampleMap } from "@shared/lib/panel-sample";
import { type EveMapChange, type EveMapLink, useChangeEveMap, useEveMap } from "@shared/lib/queries-eve-tools";
import { Button } from "@shared/ui/Button";
import { Input } from "@shared/ui/Input";
import clsx from "clsx";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { buildChains, type EveMapNode, type EveMapNote, mapAddition, nextMass } from "./eve-map";
import { findWormhole } from "./eve-wormholes";
import { MAP_EDIT } from "./MapWatch";

/**
 * Como a anotação abriu. Pelo clique, o kit do painel pede o teclado ao entrar num campo e devolve ao sair; pelo
 * atalho, a pessoa ainda está no jogo, então o próprio painel pede o teclado e devolve ao fechar (como a rota).
 */
type Editing = "click" | "shortcut" | null;

const MASS = ["eve.massStable", "eve.massReduced", "eve.massCritical"] as const;
const COMPACT_INPUT = "h-8! rounded-md! px-2! text-xs!";
/** Aberto pelo atalho fora de uma sala de voz, o aviso some sozinho: sem teclado, não há o que fechar nele. */
const NO_ROOM_NOTICE_MS = 5_000;

/** Quem mexe no mapa; nulo na prévia, que só mostra. */
type Change = ((change: EveMapChange) => void) | null;

/**
 * O mapa de wormholes da sala de voz sobre o jogo: as conexões, e anotar a assinatura, o código e a saída, marcar perto
 * de fechar e mudar a massa, como na interface. O atalho abre a anotação com o foco na assinatura.
 */
export function MapPanel() {
  const t = useT();
  const preview = useMemo(isPreview, []);
  const channelId = useVoiceConnectionStore((state) => state.target?.channelId ?? null);
  const [editing, setEditing] = useState<Editing>(null);
  // O "De" da última anotação: o próximo wormhole costuma sair do mesmo sistema. Fica aqui para sobreviver ao fechar.
  const [lastFrom, setLastFrom] = useState("");
  // Opções do painel no cartão do overlay.
  const always = usePanelOption("always", true);
  const showTimes = usePanelOption("times", true);
  const showActions = usePanelOption("actions", true);
  useMessages((message) => {
    if (message.type === MAP_EDIT && !preview) setEditing((current) => (current ? null : "shortcut"));
  });
  useEffect(() => {
    if (channelId || !editing) return;
    const timer = setTimeout(() => setEditing(null), NO_ROOM_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [channelId, editing]);

  if (preview) {
    return (
      <PanelBody label={t("eve.hudWormholes")}>
        <MapChains links={eveSampleMap(Date.now())} showTimes={showTimes} onChange={null} />
      </PanelBody>
    );
  }
  // Com a opção desligada, o painel fica vazio (e o motor o esconde) até o atalho.
  if (!always && !editing) return null;
  // Fora de uma sala de voz não há mapa: o painel só fala quando a pessoa pediu pelo atalho.
  if (!channelId) return editing ? <PanelBody label={t("eve.hudWormholes")}>{t("eve.mapNeedsRoom")}</PanelBody> : null;
  return (
    <RoomMap
      key={channelId}
      channelId={channelId}
      editing={editing}
      onEditing={setEditing}
      lastFrom={lastFrom}
      onAdded={setLastFrom}
      showTimes={showTimes}
      showActions={showActions}
    />
  );
}

function RoomMap({
  channelId,
  editing,
  onEditing,
  lastFrom,
  onAdded,
  showTimes,
  showActions,
}: {
  channelId: string;
  editing: Editing;
  onEditing: (editing: Editing) => void;
  lastFrom: string;
  onAdded: (from: string) => void;
  showTimes: boolean;
  showActions: boolean;
}) {
  const t = useT();
  const map = useEveMap(channelId);
  const change = useChangeEveMap(channelId);
  const failure = change.error ?? map.error;
  return (
    <PanelBody label={t("eve.hudWormholes")} className="gap-1.5">
      {editing ? (
        <NoteForm
          grab={editing === "shortcut"}
          lastFrom={lastFrom}
          pending={change.isPending && change.variables?.kind === "add"}
          onSubmit={(note) =>
            change.mutate(mapAddition(note), {
              onSuccess: () => {
                onAdded(note.from.trim());
                onEditing(null);
              },
            })
          }
          onDone={() => onEditing(null)}
        />
      ) : (
        <button type="button" onClick={() => onEditing("click")} className="self-start font-semibold text-brand-300 hover:underline">
          {t("eve.mapPanelAnnotate")}
        </button>
      )}
      {failure ? <p className="text-danger-400">{failure instanceof ApiError ? failure.message : t("eve.mapFailed")}</p> : null}
      {map.data?.length === 0 ? <p className="text-ink-400">{t("eve.mapEmpty")}</p> : null}
      <MapChains links={map.data ?? []} showTimes={showTimes} onChange={showActions ? change.mutate : null} />
    </PanelBody>
  );
}

/** As conexões em árvore, a partir das pontas, como na interface, no tamanho do painel. */
function MapChains({ links, showTimes, onChange }: { links: readonly EveMapLink[]; showTimes: boolean; onChange: Change }) {
  return buildChains(links).map((root, index) => (
    <div key={index} className={clsx(index > 0 && "border-t border-line pt-1")}>
      <Chain node={root} showTimes={showTimes} onChange={onChange} />
    </div>
  ));
}

function Chain({ node, showTimes, onChange }: { node: EveMapNode; showTimes: boolean; onChange: Change }) {
  return (
    <>
      <p className="font-semibold text-ink-100">{node.system || "?"}</p>
      {node.exits.length > 0 ? (
        <ul className="ml-1 flex flex-col gap-1 border-l border-line pt-0.5 pl-2">
          {node.exits.map(({ link, node: next }) => (
            <li key={link.id}>
              <Hole link={link} showTimes={showTimes} onChange={onChange} />
              <Chain node={next} showTimes={showTimes} onChange={onChange} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function Hole({ link, showTimes, onChange }: { link: EveMapLink; showTimes: boolean; onChange: Change }) {
  const t = useT();
  const massTone = link.mass === 2 ? "font-semibold text-danger-400" : link.mass === 1 ? "text-accent-300" : "text-ink-400";
  const mass = t(MASS[link.mass] ?? MASS[0]);
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-ink-500">
      <span className="font-mono text-ink-300">{[link.signature, link.type].filter(Boolean).join(" · ") || "—"}</span>
      {showTimes ? <span>{t("eve.mapCloses", { when: formatRelativeTime(link.expiresAt) })}</span> : null}
      {onChange ? (
        <>
          <button type="button" title={t("eve.massChange")} onClick={() => onChange({ kind: "update", id: link.id, mass: nextMass(link.mass) })} className={clsx(massTone, "hover:underline")}>
            {mass}
          </button>
          <button type="button" onClick={() => onChange({ kind: "update", id: link.id, endOfLife: true })} className="hover:text-ink-100 hover:underline">
            {t("eve.mapEndOfLife")}
          </button>
          <button type="button" onClick={() => onChange({ kind: "remove", id: link.id })} className="text-danger-400 hover:underline" aria-label={t("eve.mapRemove", { from: link.from, to: link.to || "?" })}>
            {t("eve.remove")}
          </button>
        </>
      ) : (
        <span className={massTone}>{mass}</span>
      )}
    </div>
  );
}

/**
 * Anotar um wormhole no próprio painel: assinatura, código, de onde e para onde. Aberta pelo atalho (`grab`), pede o
 * teclado, põe o foco na assinatura e devolve ao fechar; voltar ao jogo (a janela perde o foco) fecha, como a rota.
 */
function NoteForm({ grab, lastFrom, pending, onSubmit, onDone }: { grab: boolean; lastFrom: string; pending: boolean; onSubmit: (note: EveMapNote) => void; onDone: () => void }) {
  const t = useT();
  const [note, setNote] = useState<EveMapNote>({ from: lastFrom, signature: "", type: "", to: "" });
  const set = (field: keyof EveMapNote) => (event: { target: { value: string } }) => setNote((current) => ({ ...current, [field]: event.target.value }));
  const kind = findWormhole(note.type);
  const signature = useRef<HTMLInputElement>(null);

  // Sair do campo devolve ao jogo o teclado que o kit pediu; o que o painel pediu (`grab`) volta no efeito abaixo.
  const close = useRef(onDone);
  useEffect(() => {
    close.current = () => {
      (document.activeElement as HTMLElement | null)?.blur();
      onDone();
    };
  });

  useEffect(() => {
    if (!grab) return;
    desktopOverlayInteract(true);
    signature.current?.focus();
    const leave = () => close.current();
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("blur", leave);
      desktopOverlayInteract(false);
    };
  }, [grab]);

  function submit() {
    onSubmit(note);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.defaultPrevented) close.current();
  }

  return (
    <PanelForm onSubmit={submit} onKeyDown={onKeyDown} className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <Input ref={signature} label={t("eve.mapSignature")} value={note.signature} onChange={set("signature")} placeholder="ABC-123" maxLength={7} containerClassName="gap-0.5" className={COMPACT_INPUT} />
        <Input label={t("eve.wormholeCode")} value={note.type} onChange={set("type")} placeholder="H296" maxLength={4} containerClassName="gap-0.5" className={COMPACT_INPUT} />
        <Input label={t("eve.routeFrom")} value={note.from} onChange={set("from")} placeholder="J123456" required maxLength={40} containerClassName="gap-0.5" className={COMPACT_INPUT} />
        <Input label={t("eve.routeTo")} value={note.to} onChange={set("to")} placeholder={kind?.[0] ?? "J654321"} maxLength={40} containerClassName="gap-0.5" className={COMPACT_INPUT} />
      </div>
      {kind ? (
        <p className="text-ink-400">{t("eve.mapPanelLeads", { target: kind[0], hours: kind[1] })}</p>
      ) : note.type.trim().toUpperCase() === "K162" ? (
        <p className="text-ink-400">{t("eve.wormholeExit")}</p>
      ) : null}
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={() => close.current()} className="rounded px-2 py-1 text-xs text-ink-400 hover:text-ink-100">
          {t("eve.routePanelCancel")}
        </button>
        <Button type="submit" size="sm" loading={pending}>
          {t("eve.mapAdd")}
        </Button>
      </div>
    </PanelForm>
  );
}
