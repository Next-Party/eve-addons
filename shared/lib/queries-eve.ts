import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { api, ApiError } from "../host/api";
import { realtime, RealtimeEvent } from "../host/realtime";
import { readService } from "../host/service";
import type { EveNearbySystem } from "./eve-intel";
import { type EveMark, mergeMarks, useEveScanSettings } from "./eve-threat";
import { type EvePilotStats, fetchEvePilot } from "./eve-zkillboard";

/** Retrato do personagem no servidor de imagens do EVE (não precisa de cópia nossa). */
export function evePortraitUrl(characterId: number, size = 64): string {
  return `https://images.evetech.net/characters/${characterId}/portrait?size=${size}`;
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

/** O wormhole por que se chega a um sistema da rota; `signature` é a do lado de quem entra. */
export interface EveRouteHole {
  signature: string;
  type: string;
  maxShip: string;
  expiresAt: string;
}

export interface EveRouteHop {
  system: string;
  security: number;
  kills: number;
  gates: EveGateActivity[];
  /** Nulo: por stargate. */
  wormhole?: EveRouteHole | null;
}

export interface EveRouteAnswer {
  live: boolean;
  hops: EveRouteHop[];
  /** Os camps de que a rota desviou. */
  avoided?: EveGateActivity[];
  /** O EVE-Scout não respondeu: a rota é só por stargates. */
  wormholesDown?: boolean;
}

export interface EveRouteOptions {
  /** Desvia dos portões com camp enquanto houver outro caminho. */
  avoidCamps: boolean;
  /** Usa os wormholes de Thera e Turnur. */
  wormholes: boolean;
  /** Sistemas em que a rota não entra. */
  avoid: string[];
}

export interface EveRouteInput extends EveRouteOptions {
  /** Da origem ao destino, na ordem da viagem. */
  stops: string[];
  /** A mais segura, mesmo que mais longa; senão, a mais curta. */
  highSec: boolean;
}

const LIVE_MS = 15_000;

/** Os portões com naves destruídas agora. `enabled` falso não consulta (o painel com a lista desligada). */
export function useEveGateCamps(enabled = true) {
  return useQuery({
    queryKey: ["eve", "gate-camps"] as const,
    queryFn: () => readService<{ live: boolean; gates: EveGateActivity[] }>("gate-camps"),
    enabled,
    refetchInterval: LIVE_MS,
  });
}

/** A rota vigiada. Segue atualizando com a aba escondida: quem joga está com o EVE na frente. */
export function useEveRoute(route: EveRouteInput | null) {
  return useQuery({
    queryKey: ["eve", "route", route] as const,
    queryFn: () =>
      readService<EveRouteAnswer>(
        `route?${new URLSearchParams([
          ["from", route!.stops[0]!],
          ...route!.stops.slice(1, -1).map((stop) => ["via", stop]),
          ["to", route!.stops.at(-1)!],
          ["highSec", String(route!.highSec)],
          ["avoidCamps", String(route!.avoidCamps)],
          ["wormholes", String(route!.wormholes)],
          ...route!.avoid.map((system) => ["avoid", system]),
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
    queryFn: () => readService<EveNearbySystem[]>(`nearby?${new URLSearchParams({ system: system! })}`),
    enabled: system !== null,
    staleTime: Infinity,
    // O serviço fora do ar, ou o mapa dele carregando: insiste, cada vez mais devagar, porque sem os vizinhos o intel não
    // avisa nada. Até lá o motivo está em `failureReason`.
    retry: (_count, error) => error instanceof ApiError && error.status === 503,
    retryDelay: (count) => Math.min(5_000 * 2 ** count, 60_000),
  });
}

export interface EvePilot {
  id: number;
  name: string;
  corporation: string | null;
  alliance: string | null;
}

/** Um contato do personagem no jogo, de -10 a 10. */
export interface EveStanding {
  name: string;
  standing: number;
}

/** Os standings que a pessoa acabou de autorizar (ver `startEveStandings`). */
export const readEveStandings = () => api.get<EveStanding[]>("/api/v1/me/eve/standings");

/** Nomes por pedido (o teto do servidor). */
const NAMES_BATCH = 500;
const NO_PILOTS: EvePilot[] = [];

/** Quem são estes pilotos e o PvP de cada um. `idle` sem nomes. */
export function useEveLocal(names: string[]) {
  const query = useQuery({
    queryKey: ["eve", "local", names] as const,
    queryFn: async () => {
      const pilots: EvePilot[] = [];
      for (let start = 0; start < names.length; start += NAMES_BATCH) {
        pilots.push(...(await api.post<EvePilot[]>("/api/v1/me/eve/local", { names: names.slice(start, start + NAMES_BATCH) })));
      }
      return pilots;
    },
    enabled: names.length > 0,
    staleTime: 60_000,
    retry: false,
  });
  const pilots = query.data ?? NO_PILOTS;
  const ids = useMemo(() => pilots.map((pilot) => pilot.id), [pilots]);
  const status: "idle" | "pending" | "success" | "error" = names.length === 0 ? "idle" : query.isFetching && !query.data ? "pending" : query.status;
  return { pilots, stats: useEveLocalStats(ids), status, error: query.error, refetch: query.refetch };
}

const HOUR_MS = 60 * 60_000;

/** O zKillboard atualiza cada piloto de hora em hora; a análise e os detalhes usam a mesma resposta. */
const pilotQuery = (id: number) => ({
  queryKey: ["eve", "pilot", id] as const,
  queryFn: () => fetchEvePilot(id),
  staleTime: HOUR_MS,
  gcTime: HOUR_MS,
  retry: false,
});

export function useEvePilotDetails(id: number) {
  return useQuery({ ...pilotQuery(id), select: ({ details }) => details });
}

/** A marca que alguém fez para uma comunidade inteira. */
export interface EveGuildMark extends EveMark {
  id: string;
  communityId: string;
  author: string;
  canDelete: boolean;
}

const marksKey = ["eve", "marks"] as const;

/** As marcas das comunidades da pessoa; mudam na hora em que alguém marca. */
export function useEveGuildMarks() {
  const queryClient = useQueryClient();
  useEffect(() => realtime.on(RealtimeEvent.EveMarksUpdated, () => void queryClient.invalidateQueries({ queryKey: marksKey })), [queryClient]);
  return useQuery({ queryKey: marksKey, queryFn: () => api.get<EveGuildMark[]>("/api/v1/me/eve/marks"), staleTime: 5 * 60_000, retry: false });
}

export function useChangeEveGuildMarks() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, { communityId: string; marks: readonly EveMark[] } | { remove: string }>({
    mutationFn: (change) =>
      "remove" in change ? api.delete<void>(`/api/v1/me/eve/marks/${change.remove}`) : api.post<void>(`/api/v1/me/eve/marks/${change.communityId}`, { marks: change.marks }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: marksKey }),
  });
}

/** As marcas que valem na análise: as da pessoa vencem as da guilda; entre duas da guilda com o mesmo nome, a de ameaça. */
export function useEveMarks(): EveMark[] {
  const mine = useEveScanSettings((state) => state.marks);
  const guild = useEveGuildMarks().data;
  return useMemo(() => {
    const shared = guild ?? [];
    return mergeMarks([...shared.filter((mark) => mark.level === "safe"), ...shared.filter((mark) => mark.level === "high")], mine);
  }, [mine, guild]);
}

/** Pilotos por vez: a lista vai se completando na tela. */
const STATS_BATCH = 10;

/** O PvP de cada piloto, um lote por vez. Quem o zKillboard não respondeu fica de fora. */
export function useEveLocalStats(ids: number[]): ReadonlyMap<number, EvePilotStats> {
  const queryClient = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: ["eve", "local-stats", ids.join(",")] as const,
    queryFn: async ({ pageParam }) => {
      const pilots = await Promise.allSettled(ids.slice(pageParam, pageParam + STATS_BATCH).map((id) => queryClient.fetchQuery(pilotQuery(id))));
      return pilots.flatMap((pilot) => (pilot.status === "fulfilled" ? [pilot.value.stats] : []));
    },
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
