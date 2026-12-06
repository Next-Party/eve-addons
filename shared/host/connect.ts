import { setEveHost } from "./index";
import { setAddonPages, type PageRole } from "./pages";

export interface PageIdentity {
  addon: string;
  role: PageRole;
  panel?: string;
}

/**
 * A emenda única entre as páginas e quem as hospeda. Em `npm run dev`, liga o host de desenvolvimento, com dados de
 * exemplo. No build, a ponte de verdade (o protocolo com o programa que hospeda) vem do kit do Next-Party/overlay e
 * entra aqui; até lá, a página publicada avisa que precisa ser aberta por ele. O `import.meta.env.DEV` é trocado por
 * `false` no build, e o host de exemplo nem entra no pacote.
 */
export async function connectHost(page: PageIdentity): Promise<void> {
  if (import.meta.env.DEV) {
    const dev = await import("../dev-host");
    setEveHost(dev.createDevHost());
    setAddonPages(dev.createDevPages(page));
    return;
  }
  throw new HostMissingError();
}

/** A página foi aberta fora de um host que fala o protocolo dos addons. */
export class HostMissingError extends Error {
  constructor() {
    super("Esta página é de um addon: abra pelo programa que hospeda os addons.");
    this.name = "HostMissingError";
  }
}
