"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { EveOrganization } from "./queries-eve";

// ------------------------------------------------------------------ mapa de wormholes da sala (ADR 0080)

export interface EveMapLink {
  id: string;
  from: string;
  to: string;
  signature: string;
  type: string;
  /** 0 estável, 1 reduzida, 2 crítica. */
  mass: number;
  expiresAt: string;
}

const mapKey = (channelId: string) => ["eve", "map", channelId] as const;

export function useEveMap(channelId: string | null) {
  return useQuery({
    queryKey: mapKey(channelId ?? ""),
    queryFn: () => api.get<EveMapLink[]>(`/api/v1/me/eve/map/${channelId}`),
    enabled: channelId !== null,
    // O que os outros da sala mudam aparece na próxima leitura.
    refetchInterval: 5_000,
  });
}

export type EveMapChange =
  | { kind: "add"; from: string; to: string; signature: string; type: string; hours: number | null }
  | { kind: "update"; id: string; to?: string; mass?: number; endOfLife?: boolean }
  | { kind: "remove"; id: string };

export function useChangeEveMap(channelId: string) {
  const queryClient = useQueryClient();
  const path = `/api/v1/me/eve/map/${channelId}`;
  return useMutation<unknown, Error, EveMapChange>({
    mutationFn: (change) => {
      if (change.kind === "remove") return api.delete<void>(`${path}/${change.id}`);
      if (change.kind === "add") {
        const { from, to, signature, type, hours } = change;
        return api.post<EveMapLink>(path, { from, to, signature, type, hours });
      }
      const { to, mass, endOfLife } = change;
      return api.patch<EveMapLink>(`${path}/${change.id}`, { to, mass, endOfLife });
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: mapKey(channelId) }),
  });
}

// ------------------------------------------------------------------ itens e mercado

/** Os itens do mercado do jogo, nome → id: um arquivo do site, baixado só por quem abre um addon que usa. */
export function useEveTypes() {
  return useQuery({
    queryKey: ["eve", "types"] as const,
    queryFn: async () => {
      const response = await fetch("/eve/types.json");
      if (!response.ok) throw new Error(`types.json: ${response.status}`);
      return (await response.json()) as Record<string, number>;
    },
    staleTime: Infinity,
  });
}

export interface EveMarketItem {
  hubs: { hub: string; sell: number | null; sellVolume: number; buy: number | null; buyVolume: number }[];
  history: { date: string; average: number; volume: number }[];
}

export function useEveMarket(typeId: number | null) {
  return useQuery({
    queryKey: ["eve", "market", typeId] as const,
    queryFn: () => api.get<EveMarketItem>(`/api/v1/me/eve/market/${typeId}`),
    enabled: typeId !== null,
    staleTime: 5 * 60_000,
  });
}

// ------------------------------------------------------------------ builds: pessoais (comunidade vazia) ou da comunidade

export interface EveFit {
  id: string;
  ship: string;
  name: string;
  eft: string;
  author: string;
  canDelete: boolean;
  createdAt: string;
}

const fitsPath = (communityId: string) => `/api/v1/me/eve/fits${communityId ? `/${communityId}` : ""}`;
const fitsKey = (communityId: string) => ["eve", "fits", communityId] as const;

export function useEveFits(communityId: string) {
  return useQuery({
    queryKey: fitsKey(communityId),
    queryFn: () => api.get<EveFit[]>(fitsPath(communityId)),
  });
}

export function useAddEveFit(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (eft: string) => api.post<EveFit>(fitsPath(communityId), { eft }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fitsKey(communityId) }),
  });
}

export function useRemoveEveFit(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/v1/me/eve/fits/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fitsKey(communityId) }),
  });
}

// ------------------------------------------------------------------ killfeed nos canais

export interface EveKillFeed {
  id: string;
  channelId: string;
  organization: EveOrganization;
  minIsk: number;
}

const killFeedsKey = (communityId: string) => ["eve", "kill-feeds", communityId] as const;

export function useEveKillFeeds(communityId: string) {
  return useQuery({
    queryKey: killFeedsKey(communityId),
    queryFn: () => api.get<EveKillFeed[]>(`/api/v1/communities/${communityId}/eve/kill-feeds`),
  });
}

export function useAddEveKillFeed(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (feed: { channelId: string; name: string; minIsk: number }) => api.post<EveKillFeed>(`/api/v1/communities/${communityId}/eve/kill-feeds`, feed),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: killFeedsKey(communityId) }),
  });
}

export function useRemoveEveKillFeed(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/v1/communities/${communityId}/eve/kill-feeds/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: killFeedsKey(communityId) }),
  });
}
