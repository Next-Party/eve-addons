import { copyText } from "@shared/lib/copy-text";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useCurrentUserId } from "@shared/host/account";
import { ApiError } from "@shared/host/api";
import { useT } from "@shared/i18n";
import { ALERT_JUMPS, useEveIntel } from "@shared/lib/eve-intel";
import { Button } from "@shared/ui/Button";
import { ConfirmDialog } from "@shared/ui/ConfirmDialog";
import { Input } from "@shared/ui/Input";
import { Modal } from "@shared/ui/Modal";
import { Spinner } from "@shared/ui/Spinner";
import { Switch } from "@shared/ui/Switch";
import { ToggleRow } from "@shared/ui/ToggleRow";
import {
  type EveNetwork,
  networkInviteLink,
  readInviteCode,
  useEveNetwork,
  useEveNetworkAction,
  useEveNetworks,
  useEveNetworkSearch,
} from "./queries-eve-networks";

const ROLE = { owner: "eve.networkRoleOwner", moderator: "eve.networkRoleModerator", member: "eve.networkRoleMember" } as const;
const SELECT = "h-11 rounded-[10px] border border-line-strong bg-base-950 px-3 text-sm text-ink-100";

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

/**
 * As redes de intel (ADR 0080), em Meu EVE: as da pessoa, criar, procurar as públicas e entrar por convite; para onde vão
 * os avisos dela e de que distância ela recebe. `invite`: o código do link `?rede=` que abriu a página.
 */
export function EveNetworksSection({ invite, onInviteDone }: { invite: string | null; onInviteDone: () => void }) {
  const t = useT();
  const { data: networks, isPending } = useEveNetworks();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <section aria-labelledby="eve-networks-title" className="mt-8 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="eve-networks-title" className="flex-1 text-base font-semibold text-ink-100">
          {t("eve.networksTitle")}
        </h2>
        <Button size="sm" onClick={() => setCreating(true)}>
          {t("eve.networkCreate")}
        </Button>
      </div>
      <p className="text-sm text-ink-500">{t("eve.networksLead")}</p>

      {isPending ? <Spinner /> : null}
      {networks?.length === 0 ? <p className="text-sm text-ink-400">{t("eve.networksEmpty")}</p> : null}
      {networks?.map((network) => (
        <NetworkRow key={network.id} network={network} onOpen={() => setOpen(network.id)} />
      ))}

      <SearchNetworks />
      <JoinByLink />
      <SendTargets networks={networks} />

      {creating ? <CreateNetwork onClose={() => setCreating(false)} onCreated={setOpen} /> : null}
      {open ? <NetworkDetail id={open} onClose={() => setOpen(null)} /> : null}
      {invite ? <JoinInvite code={invite} onClose={onInviteDone} /> : null}
    </section>
  );
}

function NetworkRow({ network, onOpen }: { network: EveNetwork; onOpen: () => void }) {
  const t = useT();
  const action = useEveNetworkAction();
  const facts = [
    t(network.public ? "eve.networkPublic" : "eve.networkPrivate"),
    t(ROLE[network.role]),
    t("eve.networkMembers", { count: network.members }),
    network.pending ? t("eve.networkPending") : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line-strong bg-base-850 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink-100">{network.name}</p>
        <p className="text-xs text-ink-500">
          {facts.join(" · ")}
          {network.requests > 0 ? <span className="font-semibold text-warning-400"> · {t("eve.networkRequests", { count: network.requests })}</span> : null}
        </p>
      </div>
      {network.pending ? null : (
        <Switch checked={network.active} label={t("eve.networkActive")} disabled={action.isPending} onChange={(active) => action.mutate({ kind: "active", id: network.id, active })} />
      )}
      <Button size="sm" variant="secondary" onClick={onOpen}>
        {t("eve.networkOpen")}
      </Button>
    </div>
  );
}

function CreateNetwork({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const t = useT();
  const action = useEveNetworkAction();
  const [name, setName] = useState("");
  const [isPublic, setPublic] = useState(false);
  const [approval, setApproval] = useState(true);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const created = (await action.mutateAsync({ kind: "create", name, public: isPublic, approval })) as EveNetwork;
    onClose();
    onCreated(created.id);
  }

  return (
    <Modal open title={t("eve.networkCreate")} onClose={onClose}>
      <form onSubmit={(event) => void submit(event).catch(() => undefined)} className="flex flex-col gap-3">
        <Input label={t("eve.networkName")} value={name} maxLength={40} minLength={3} required autoFocus onChange={(event) => setName(event.target.value)} />
        <ToggleRow label={t("eve.networkPublic")} description={t("eve.networkPublicHint")} checked={isPublic} onChange={setPublic} />
        <ToggleRow label={t("eve.networkApproval")} description={t("eve.networkApprovalHint")} checked={approval} onChange={setApproval} />
        {action.error ? (
          <p role="alert" className="text-sm text-danger-400">
            {errorText(action.error, t("modules.failed"))}
          </p>
        ) : null}
        <Button type="submit" loading={action.isPending} className="self-end">
          {t("eve.networkCreate")}
        </Button>
      </form>
    </Modal>
  );
}

function SearchNetworks() {
  const t = useT();
  const [term, setTerm] = useState("");
  const found = useEveNetworkSearch(term);
  const action = useEveNetworkAction();
  return (
    <div className="mt-2 flex flex-col gap-2">
      <Input label={t("eve.networkSearch")} value={term} maxLength={40} onChange={(event) => setTerm(event.target.value)} />
      {found.data?.map((network) => (
        <div key={network.id} className="flex items-center gap-3 rounded-[10px] bg-base-850 px-4 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate text-ink-100">{network.name}</span>
          <span className="text-xs text-ink-500">{t("eve.networkMembers", { count: network.members })}</span>
          {network.joined ? (
            <span className="text-xs text-ink-400">{t("eve.networkJoined")}</span>
          ) : (
            <Button size="sm" variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ kind: "join", id: network.id })}>
              {t(network.approval ? "eve.networkAsk" : "eve.networkJoin")}
            </Button>
          )}
        </div>
      ))}
      {action.error ? (
        <p role="alert" className="text-sm text-danger-400">
          {errorText(action.error, t("modules.failed"))}
        </p>
      ) : null}
    </div>
  );
}

function JoinByLink() {
  const t = useT();
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const action = useEveNetworkAction();
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const code = readInviteCode(text);
        setInvalid(code === null);
        if (code) action.mutate({ kind: "join-code", code }, { onSuccess: () => setText("") });
      }}
    >
      <Input
        label={t("eve.networkInvitePaste")}
        value={text}
        maxLength={200}
        containerClassName="flex-1"
        error={invalid ? t("eve.networkInviteInvalid") : action.error ? errorText(action.error, t("modules.failed")) : undefined}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit" variant="secondary" loading={action.isPending} disabled={text.trim().length === 0}>
        {t("eve.networkJoin")}
      </Button>
    </form>
  );
}

/** O convite do link `?rede=`: confirma antes de entrar. */
function JoinInvite({ code, onClose }: { code: string; onClose: () => void }) {
  const t = useT();
  const action = useEveNetworkAction();
  return (
    <ConfirmDialog
      open
      tone="primary"
      title={t("eve.networkJoinTitle")}
      description={t("eve.networkJoinLead")}
      confirmLabel={t("eve.networkJoin")}
      pending={action.isPending}
      error={action.error ? errorText(action.error, t("modules.failed")) : null}
      onConfirm={() => action.mutate({ kind: "join-code", code }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}

/** Para onde vão os avisos da pessoa, e de que distância ela recebe. Fica neste PC, como os canais de intel. */
function SendTargets({ networks }: { networks: EveNetwork[] | undefined }) {
  const t = useT();
  const { sendNetworks, sendGuild, alertJumps, configure } = useEveIntel();
  const rangeId = useId();
  const usable = (networks ?? []).filter((network) => !network.pending);
  // Rede que a pessoa deixou, ou de que foi tirada, sai dos destinos. Só com a lista carregada.
  useEffect(() => {
    if (!networks) return;
    const kept = sendNetworks.filter((id) => networks.some((network) => network.id === id && !network.pending));
    if (kept.length !== sendNetworks.length) configure({ sendNetworks: kept });
  }, [networks, sendNetworks, configure]);

  const toggle = (id: string, on: boolean) => configure({ sendNetworks: on ? [...sendNetworks, id] : sendNetworks.filter((item) => item !== id) });
  return (
    <div className="mt-4 flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-ink-100">{t("eve.sendTitle")}</h3>
      <p className="text-xs text-ink-500">{t("eve.sendHint")}</p>
      {usable.map((network) => (
        <ToggleRow
          key={network.id}
          label={network.name}
          description={t("eve.networkMembers", { count: network.members })}
          checked={sendNetworks.includes(network.id)}
          onChange={(on) => toggle(network.id, on)}
        />
      ))}
      <ToggleRow label={t("eve.sendGuild")} description={t("eve.sendGuildHint")} checked={sendGuild} onChange={(on) => configure({ sendGuild: on })} />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-200">
        <label htmlFor={rangeId}>{t("eve.alertRange")}</label>
        <select id={rangeId} value={alertJumps} onChange={(event) => configure({ alertJumps: Number(event.target.value) })} className={SELECT}>
          {ALERT_JUMPS.map((value) => (
            <option key={value} value={value}>
              {value === 0 ? t("eve.alertRangeAny") : t("eve.alertRangeJumps", { count: value })}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-ink-500">{t("eve.alertRangeHint")}</p>
    </div>
  );
}

/** Uma rede: o convite, o jeito dela (dono), os pedidos e os membros, e sair ou apagar. */
function NetworkDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const meId = useCurrentUserId();
  const { data, isPending, error } = useEveNetwork(id);
  const action = useEveNetworkAction();
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const network = data?.network;
  const owner = network?.role === "owner";
  const moderator = network !== undefined && network.role !== "member" && !network.pending;
  const requests = data?.members.filter((member) => member.pending) ?? [];
  const members = data?.members.filter((member) => !member.pending) ?? [];
  const link = data?.inviteCode ? networkInviteLink(data.inviteCode) : null;

  return (
    <Modal open title={network?.name ?? t("eve.networksTitle")} onClose={onClose}>
      {isPending ? <Spinner /> : null}
      {error ? <p className="text-sm text-danger-400">{errorText(error, t("modules.failed"))}</p> : null}
      {network ? (
        <div className="flex flex-col gap-4">
          {network.pending ? <p className="text-sm text-ink-300">{t("eve.networkPending")}</p> : null}

          {moderator && link ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold text-ink-300">{t("eve.networkInvite")}</p>
              <div className="flex items-center gap-2">
                {/* Um campo só de leitura: o link inteiro dá para selecionar e copiar à mão, mesmo cortado na tela. */}
                <input
                  readOnly
                  aria-label={t("eve.networkInvite")}
                  value={link}
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-[8px] bg-base-950 px-3 py-2 font-mono text-xs text-ink-200 outline-none select-text focus:ring-1 focus:ring-brand-500"
                />
                <Button size="sm" variant="secondary" onClick={() => void copyText(link).then(() => setCopied(true), () => setCopied(false))}>
                  {t(copied ? "eve.networkInviteCopied" : "eve.networkInviteCopy")}
                </Button>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="self-start"
                title={t("eve.networkInviteNewHint")}
                onClick={() => {
                  setCopied(false);
                  action.mutate({ kind: "invite", id });
                }}
              >
                {t("eve.networkInviteNew")}
              </Button>
            </div>
          ) : null}

          {owner ? (
            <div className="flex flex-col gap-2">
              <ToggleRow label={t("eve.networkPublic")} description={t("eve.networkPublicHint")} checked={network.public} onChange={(on) => action.mutate({ kind: "update", id, public: on })} />
              <ToggleRow label={t("eve.networkApproval")} description={t("eve.networkApprovalHint")} checked={network.approval} onChange={(on) => action.mutate({ kind: "update", id, approval: on })} />
            </div>
          ) : null}

          {moderator && requests.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold text-ink-300">{t("eve.networkRequestsTitle")}</p>
              {requests.map((member) => (
                <div key={member.userId} className="flex items-center gap-2 rounded-[10px] bg-base-850 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink-100">{member.name}</span>
                  <Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ kind: "approve", id, userId: member.userId })}>
                    {t("eve.networkApprove")}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ kind: "remove", id, userId: member.userId })}>
                    {t("eve.networkReject")}
                  </Button>
                </div>
              ))}
            </div>
          ) : null}

          {members.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold text-ink-300">{t("eve.networkMembersTitle")}</p>
              {members.map((member) => (
                <div key={member.userId} className="flex flex-wrap items-center gap-2 rounded-[10px] bg-base-850 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink-100">{member.name}</span>
                  <span className="text-xs text-ink-500">{t(ROLE[member.role])}</span>
                  {owner && member.role !== "owner" ? (
                    <Button size="sm" variant="ghost" disabled={action.isPending} onClick={() => action.mutate({ kind: "role", id, userId: member.userId, moderator: member.role !== "moderator" })}>
                      {t(member.role === "moderator" ? "eve.networkDemote" : "eve.networkPromote")}
                    </Button>
                  ) : null}
                  {member.userId !== meId && member.role !== "owner" && (owner || (moderator && member.role === "member")) ? (
                    <Button size="sm" variant="ghost" disabled={action.isPending} onClick={() => action.mutate({ kind: "remove", id, userId: member.userId })}>
                      {t("eve.networkRemove")}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {action.error ? (
            <p role="alert" className="text-sm text-danger-400">
              {errorText(action.error, t("modules.failed"))}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            {owner ? (
              <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
                {t("eve.networkDelete")}
              </Button>
            ) : meId ? (
              <Button variant="secondary" size="sm" disabled={action.isPending} onClick={() => action.mutate({ kind: "remove", id, userId: meId }, { onSuccess: onClose })}>
                {t("eve.networkLeave")}
              </Button>
            ) : null}
            {/* Ao criar a rede, esta janela abre sozinha (para copiar o convite): fechar não pode depender só do X. */}
            <Button size="sm" onClick={onClose}>
              {t("common.close")}
            </Button>
          </div>
          <ConfirmDialog
            open={deleting}
            title={t("eve.networkDelete")}
            description={t("eve.networkDeleteConfirm", { name: network.name })}
            confirmLabel={t("eve.networkDelete")}
            pending={action.isPending}
            onConfirm={() => action.mutate({ kind: "delete", id }, { onSuccess: onClose })}
            onClose={() => setDeleting(false)}
          />
        </div>
      ) : null}
    </Modal>
  );
}
