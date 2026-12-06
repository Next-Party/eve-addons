import { eveHost, type EveVoiceState, type EveVoiceStore } from "./index";

/** O store da voz de quem hospeda: `useVoiceConnectionStore(selector)` e `.getState()`, como um store do zustand. */
export const useVoiceConnectionStore: EveVoiceStore = Object.assign(<Selected>(selector: (state: EveVoiceState) => Selected) => eveHost().useVoiceConnectionStore(selector), {
  getState: () => eveHost().useVoiceConnectionStore.getState(),
});

/**
 * A identidade no SFU é o id do usuário sem hífens. Recompô-la mantém a cor do avatar igual
 * à do restante da interface, que usa o id canônico.
 */
export function userIdFromIdentity(identity: string): string {
  if (!/^[0-9a-f]{32}$/i.test(identity)) return identity;

  const lower = identity.toLowerCase();
  return `${lower.slice(0, 8)}-${lower.slice(8, 12)}-${lower.slice(12, 16)}-${lower.slice(16, 20)}-${lower.slice(20)}`;
}
