"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { api, ApiError } from "./api";
import type { EveNearbySystem } from "./eve-intel";

/** Personagem do EVE Online da própria pessoa (ADR 0077). */
export interface EveCharacter {
  id: number;
  name: string;
  isMain: boolean;
  shared: boolean;
  addedAt: string;
}

export const eveKeys = { mine: ["eve", "mine"] as const };

/** Retrato do personagem no servidor de imagens do EVE (não precisa de cópia nossa). */
export function evePortraitUrl(characterId: number, size = 64): string {
  return `https://images.evetech.net/characters/${characterId}/portrait?size=${size}`;
}

export function useMyEveCharacters(enabled = true) {
  return useQuery({
    queryKey: eveKeys.mine,
    queryFn: () => api.get<EveCharacter[]>("/api/v1/me/eve/characters"),
    enabled,
    // O app antigo adiciona pelo navegador: o personagem aparece ao voltar.
    refetchOnWindowFocus: "always",
  });
}

export function useUpdateEveCharacter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number;
      shared?: boolean;
      main?: boolean;
    }) => api.patch<EveCharacter>(`/api/v1/me/eve/characters/${id}`, body),
    // A principal nova muda as outras linhas.
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: eveKeys.mine }),
  });
}

export function useRemoveEveCharacter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api.delete<void>(`/api/v1/me/eve/characters/${id}`),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: eveKeys.mine }),
  });
}

/** Corporação ou aliança do EVE (ADR 0077). */
export interface EveOrganization {
  id: number;
  kind: "corporation" | "alliance";
  name: string;
  ticker: string;
}

export interface EveRoleRule {
  id: string;
  roleId: string;
  organization: EveOrganization;
  members: number;
}

export interface EveMemberOrganization {
  organization: EveOrganization;
  members: number;
}

const rulesKey = (communityId: string) =>
  ["eve", "rules", communityId] as const;
const orgsKey = (communityId: string) =>
  ["eve", "organizations", communityId] as const;

/** Logo da corporação/aliança no servidor de imagens do EVE. */
export function eveLogoUrl(
  organization: Pick<EveOrganization, "id" | "kind">,
  size = 64,
): string {
  return `https://images.evetech.net/${organization.kind === "alliance" ? "alliances" : "corporations"}/${organization.id}/logo?size=${size}`;
}

export function useEveRoleRules(communityId: string, enabled = true) {
  return useQuery({
    queryKey: rulesKey(communityId),
    queryFn: () =>
      api.get<EveRoleRule[]>(
        `/api/v1/communities/${communityId}/eve/role-rules`,
      ),
    enabled,
  });
}

/** Corporações e alianças que aparecem nos personagens dos membros: o atalho para escolher. */
export function useEveMemberOrganizations(communityId: string, enabled = true) {
  return useQuery({
    queryKey: orgsKey(communityId),
    queryFn: () =>
      api.get<EveMemberOrganization[]>(
        `/api/v1/communities/${communityId}/eve/organizations`,
      ),
    enabled,
  });
}

/** Nome exato → corporação/aliança, pela ESI. */
export function useResolveEveName() {
  return useMutation({
    mutationFn: (name: string) =>
      api.post<EveOrganization[]>("/api/v1/eve/resolve", { name }),
  });
}

export function useCreateEveRoleRule(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { roleId: string; organizationId: number }) =>
      api.post<EveRoleRule>(
        `/api/v1/communities/${communityId}/eve/role-rules`,
        body,
      ),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: rulesKey(communityId) }),
  });
}

export function useDeleteEveRoleRule(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ruleId: string) =>
      api.delete<void>(
        `/api/v1/communities/${communityId}/eve/role-rules/${ruleId}`,
      ),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: rulesKey(communityId) }),
  });
}

/** Um piloto no roster do EVE da comunidade (ADR 0078). */
export interface EveRosterEntry {
  id: number;
  name: string;
  isMain: boolean;
  userId: string;
  member: string;
  corporation: EveOrganization | null;
  alliance: EveOrganization | null;
}

export function useEveRoster(communityId: string) {
  return useQuery({
    queryKey: ["eve", "roster", communityId] as const,
    queryFn: () => api.get<EveRosterEntry[]>(`/api/v1/communities/${communityId}/eve/roster`),
    staleTime: 60_000,
  });
}

/** Movimento num stargate na última hora (ADR 0080). */
export interface EveGateActivity {
  system: string;
  security: number;
  to: string;
  kills: number;
  lastKillAt: string;
  camped: boolean;
}

export interface EveRouteHop {
  system: string;
  security: number;
  kills: number;
  gates: EveGateActivity[];
}

export interface EveRouteInput {
  /** Da origem ao destino, na ordem da viagem. */
  stops: string[];
  /** A mais segura, mesmo que mais longa; senão, a mais curta. */
  highSec: boolean;
}

const LIVE_MS = 15_000;

export function useEveGateCamps() {
  return useQuery({
    queryKey: ["eve", "gate-camps"] as const,
    queryFn: () => api.get<{ live: boolean; gates: EveGateActivity[] }>("/api/v1/me/eve/gate-camps"),
    refetchInterval: LIVE_MS,
  });
}

/** A rota vigiada. Segue atualizando com a aba escondida: quem joga está com o EVE na frente. */
export function useEveRoute(route: EveRouteInput | null) {
  return useQuery({
    queryKey: ["eve", "route", route] as const,
    queryFn: () =>
      api.get<{ live: boolean; hops: EveRouteHop[] }>(
        `/api/v1/me/eve/route?${new URLSearchParams([
          ["from", route!.stops[0]!],
          ...route!.stops.slice(1, -1).map((stop) => ["via", stop]),
          ["to", route!.stops.at(-1)!],
          ["highSec", String(route!.highSec)],
        ])}`,
      ),
    enabled: route !== null,
    retry: false,
    refetchInterval: LIVE_MS,
    refetchIntervalInBackground: true,
  });
}

/** Os sistemas perto da pessoa, para reconhecer os nomes nos canais de intel. */
export function useEveNearby(system: string | null) {
  return useQuery({
    queryKey: ["eve", "nearby", system] as const,
    queryFn: () => api.get<EveNearbySystem[]>(`/api/v1/me/eve/nearby?${new URLSearchParams({ system: system! })}`),
    enabled: system !== null,
    staleTime: Infinity,
    // O mapa pode estar carregando (503) logo depois de instalar.
    retry: (count, error) => count < 10 && error instanceof ApiError && error.status === 503,
    retryDelay: 5_000,
  });
}

export interface EvePilot {
  id: number;
  name: string;
  corporation: string | null;
  alliance: string | null;
}

export interface EvePilotStats {
  id: number;
  kills: number;
  losses: number;
  danger: number | null;
}

/** Um contato do personagem no jogo, de -10 a 10. */
export interface EveStanding {
  name: string;
  standing: number;
}

/** Os standings que a pessoa acabou de autorizar (ver `startEveStandings`). */
export const readEveStandings = () => api.get<EveStanding[]>("/api/v1/me/eve/standings");

export function useScanEveLocal() {
  return useMutation({ mutationFn: (names: string[]) => api.post<EvePilot[]>("/api/v1/me/eve/local", { names }) });
}

/** Pilotos por pedido de PvP (o teto do servidor). */
const STATS_BATCH = 10;

/** O PvP de cada piloto, um lote por vez: o zKillboard pede para não receber rajadas. */
export function useEveLocalStats(ids: number[]): ReadonlyMap<number, EvePilotStats> {
  const query = useInfiniteQuery({
    queryKey: ["eve", "local-stats", ids.join(",")] as const,
    queryFn: ({ pageParam }) =>
      api.get<EvePilotStats[]>(`/api/v1/me/eve/local/stats?${ids.slice(pageParam, pageParam + STATS_BATCH).map((id) => `ids=${id}`).join("&")}`),
    initialPageParam: 0,
    getNextPageParam: (_last, _pages, offset) => (offset + STATS_BATCH < ids.length ? offset + STATS_BATCH : undefined),
    enabled: ids.length > 0,
    staleTime: Infinity,
  });
  const { data, hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
  return useMemo(() => new Map(data?.pages.flat().map((stats) => [stats.id, stats])), [data]);
}
