import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { askEve, eveData, readService } from "../host/service";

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
    queryFn: () => eveData<EveMapLink[]>("get", `map/${channelId}`, undefined, channelId!),
    enabled: channelId !== null,
    // O que os outros da sala mudam aparece na próxima leitura.
    refetchInterval: 5_000,
  });
}

/** Um wormhole de Thera ou Turnur (`hub`), pelo EVE-Scout. */
export interface EveScoutHole {
  id: string;
  hub: string;
  hubSignature: string;
  type: string;
  system: string;
  signature: string;
  /** hs, ls, ns ou c1 a c13. */
  class: string;
  region: string;
  maxShip: string;
  expiresAt: string;
}

export function useEveScout() {
  return useQuery({
    queryKey: ["eve", "scout"] as const,
    queryFn: () => readService<EveScoutHole[]>("scout"),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
  });
}

export type EveMapChange =
  | { kind: "add"; from: string; to: string; signature: string; type: string; hours: number | null }
  | { kind: "update"; id: string; to?: string; mass?: number; endOfLife?: boolean }
  | { kind: "remove"; id: string };

export function useChangeEveMap(channelId: string) {
  const queryClient = useQueryClient();
  const path = `map/${channelId}`;
  return useMutation<unknown, Error, EveMapChange>({
    mutationFn: (change) => {
      if (change.kind === "remove") return eveData<void>("delete", `${path}/${change.id}`, undefined, channelId);
      if (change.kind === "add") {
        const { from, to, signature, type, hours } = change;
        return eveData<EveMapLink>("post", path, { from, to, signature, type, hours }, channelId);
      }
      const { to, mass, endOfLife } = change;
      return eveData<EveMapLink>("patch", `${path}/${change.id}`, { to, mass, endOfLife }, channelId);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: mapKey(channelId) }),
  });
}

// ------------------------------------------------------------------ itens e mercado

/** Um arquivo de dados do jogo (`scripts/eve-types.mjs`, publicado em data/ ao lado das pastas dos addons), baixado só por quem usa. */
function useEveFile<T>(file: string, enabled = true) {
  return useQuery({
    queryKey: ["eve", file] as const,
    queryFn: async () => {
      const response = await fetch(new URL(`../data/${file}.json`, window.location.href));
      if (!response.ok) throw new Error(`${file}.json: ${response.status}`);
      return (await response.json()) as Record<string, T>;
    },
    staleTime: Infinity,
    enabled,
  });
}

/** As naves por classe (classe → id → nome), das maiores para as menores. */
export const useEveShips = (enabled: boolean) => useEveFile<Record<string, string>>("ships", enabled);

/** Os itens do mercado do jogo, nome → id. */
export const useEveTypes = () => useEveFile<number>("types");

/** As categorias do mercado: id → nome, categoria de cima (0 = nenhuma) e itens. */
export const useEveGroups = () => useEveFile<[name: string, parent: number, items: number[]]>("groups");

/** Os sistemas com stargate, nome → segurança. */
export const useEveSystems = () => useEveFile<string>("systems");

export interface EveMarketItem {
  hubs: { hub: string; sell: number | null; sellVolume: number; buy: number | null; buyVolume: number }[];
  history: { date: string; average: number; volume: number }[];
}

export function useEveMarket(typeId: number | null) {
  return useQuery({
    queryKey: ["eve", "market", typeId] as const,
    queryFn: () => askEve<EveMarketItem>(`market/${typeId}`),
    enabled: typeId !== null,
    staleTime: 5 * 60_000,
  });
}

/** Um lugar que vende o item; `place` nulo é estrutura de jogadores. */
export interface EveMarketPlace {
  place: string | null;
  system: string;
  security: number;
  price: number;
  volume: number;
}

export function useEveMarketPlaces(typeId: number | null) {
  return useQuery({
    queryKey: ["eve", "market-places", typeId] as const,
    queryFn: () => askEve<EveMarketPlace[]>(`market/${typeId}/places`),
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
  /** O grupo em que ela está; vazio fora de grupo. */
  folder: string;
}

const fitsPath = (communityId: string) => `fits${communityId ? `/${communityId}` : ""}`;
const fitsKey = (communityId: string) => ["eve", "fits", communityId] as const;

export function useEveFits(communityId: string) {
  return useQuery({
    queryKey: fitsKey(communityId),
    queryFn: () => eveData<EveFit[]>("get", fitsPath(communityId)),
  });
}

export function useAddEveFit(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fit: { eft: string; folder: string }) => eveData<EveFit>("post", fitsPath(communityId), fit),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fitsKey(communityId) }),
  });
}

export function useMoveEveFit(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, folder }: { id: string; folder: string }) => eveData<void>("patch", `fits/${id}`, { folder }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fitsKey(communityId) }),
  });
}

export function useRemoveEveFit(communityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => eveData<void>("delete", `fits/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: fitsKey(communityId) }),
  });
}
