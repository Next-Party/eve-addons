import { onStorageChange } from "@shared/lib/storage-sync";
import { create } from "zustand";

const KEY = "nextparty.eve-clients-on.v1";

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

/** As miniaturas das outras contas do EVE, ligadas neste PC (ADR 0080). */
export const useEveClients = create<{ on: boolean; setOn: (on: boolean) => void }>((set) => ({
  on: typeof window !== "undefined" && read(),
  setOn: (on) => {
    set({ on });
    try {
      window.localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      // Sem storage: vale só agora.
    }
  },
}));

// Ligado na interface, a página de fundo abre a janela na hora.
onStorageChange(KEY, () => useEveClients.setState({ on: read() }));
