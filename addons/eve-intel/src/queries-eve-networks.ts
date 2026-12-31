import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { realtime, RealtimeEvent } from "@shared/host/realtime";
import { eveData } from "@shared/host/service";

/** Uma rede de intel do EVE de quem pergunta (ADR 0080). `requests`: pedidos esperando, só para quem decide. */
export interface EveNetwork {
  id: string;
  name: string;
  public: boolean;
  approval: boolean;
  role: "owner" | "moderator" | "member";
  pending: boolean;
  active: boolean;
  members: number;
  requests: number;
}

export interface EveNetworkFound {
  id: string;
  name: string;
  approval: boolean;
  members: number;
  joined: boolean;
}

export interface EveNetworkMember {
  userId: string;
  name: string;
  role: EveNetwork["role"];
  pending: boolean;
}

/** `inviteCode`: só para o dono e os moderadores. */
export interface EveNetworkDetail {
  network: EveNetwork;
  inviteCode: string | null;
  members: EveNetworkMember[];
}

const BASE = "networks";
const listKey = ["eve", "networks"] as const;
const detailKey = (id: string) => ["eve", "networks", id] as const;

/** O link que o dono manda: abre o Meu EVE pronto para entrar. */
export const networkInviteLink = (code: string) => `${window.location.origin}/app/eve?rede=${encodeURIComponent(code)}`;

/** O código de um link de convite colado inteiro, ou o código sozinho. */
export function readInviteCode(text: string): string | null {
  const trimmed = text.trim();
  let code = trimmed;
  try {
    code = new URL(trimmed).searchParams.get("rede") ?? "";
  } catch {
    // Não é link: é o código.
  }
  return /^[a-z0-9]{10}$/i.test(code) ? code.toLowerCase() : null;
}

/** Uma rede mudou (entrou alguém, foi aceito, apagada): relê tudo o que é das redes. */
function useNetworkEvents() {
  const queryClient = useQueryClient();
  useEffect(() => realtime.on(RealtimeEvent.EveNetworksUpdated, () => void queryClient.invalidateQueries({ queryKey: listKey })), [queryClient]);
}

export function useEveNetworks(enabled = true) {
  useNetworkEvents();
  return useQuery({ queryKey: listKey, queryFn: () => eveData<EveNetwork[]>("get", BASE), enabled, staleTime: 60_000, retry: false });
}

export function useEveNetwork(id: string | null) {
  return useQuery({ queryKey: detailKey(id ?? ""), queryFn: () => eveData<EveNetworkDetail>("get", `${BASE}/${id}`), enabled: id !== null, retry: false });
}

export function useEveNetworkSearch(term: string) {
  const q = term.trim();
  return useQuery({
    queryKey: ["eve", "networks", "search", q] as const,
    queryFn: () => eveData<EveNetworkFound[]>("get", `${BASE}/search?${new URLSearchParams({ q })}`),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });
}

type NetworkAction =
  | { kind: "create"; name: string; public: boolean; approval: boolean }
  | { kind: "update"; id: string; name?: string; public?: boolean; approval?: boolean }
  | { kind: "delete"; id: string }
  | { kind: "join"; id: string }
  | { kind: "join-code"; code: string }
  | { kind: "invite"; id: string }
  | { kind: "active"; id: string; active: boolean }
  | { kind: "approve"; id: string; userId: string }
  | { kind: "role"; id: string; userId: string; moderator: boolean }
  | { kind: "remove"; id: string; userId: string };

function run(action: NetworkAction): Promise<unknown> {
  switch (action.kind) {
    case "create":
      return eveData<EveNetwork>("post", BASE, { name: action.name, public: action.public, approval: action.approval });
    case "update":
      return eveData<void>("patch", `${BASE}/${action.id}`, { name: action.name, public: action.public, approval: action.approval });
    case "delete":
      return eveData<void>("delete", `${BASE}/${action.id}`);
    case "join":
      return eveData<EveNetwork>("post", `${BASE}/${action.id}/join`);
    case "join-code":
      return eveData<EveNetwork>("post", `${BASE}/join/${encodeURIComponent(action.code)}`);
    case "invite":
      return eveData<{ inviteCode: string }>("post", `${BASE}/${action.id}/invite`);
    case "active":
      return eveData<void>("put", `${BASE}/${action.id}/active`, { active: action.active });
    case "approve":
      return eveData<void>("post", `${BASE}/${action.id}/members/${action.userId}/approve`);
    case "role":
      return eveData<void>("put", `${BASE}/${action.id}/members/${action.userId}/role`, { moderator: action.moderator });
    case "remove":
      return eveData<void>("delete", `${BASE}/${action.id}/members/${action.userId}`);
  }
}

/** Tudo o que se faz numa rede; relê a lista e os detalhes depois. */
export function useEveNetworkAction() {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, NetworkAction>({
    mutationFn: run,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}
