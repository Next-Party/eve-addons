import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
// eslint-disable-next-line no-restricted-imports -- o host de exemplo, só no teste, no lugar do NextParty.
import { createDevHost, createDevPages } from "@shared/dev-host";
// eslint-disable-next-line no-restricted-imports -- idem.
import { setEveHost } from "@shared/host/index";
import { setAddonPages } from "@shared/host/pages";
import { useWatchedRoute } from "@shared/lib/eve-route";
import { EveGatesView } from "./EveGatesView";
import { RoutePanel } from "./RoutePanel";
import { RouteWatch } from "./RouteWatch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const route = { live: true, hops: [{ system: "Jita", security: 0.9, kills: 0, gates: [] }, { system: "Perimeter", security: 0.9, kills: 0, gates: [] }], avoided: [], wormholesDown: false };
const CLEAR = "Nenhum camp nem nave destruída";
let down: boolean;
let client: QueryClient;
const hostGet = vi.fn();

beforeEach(() => {
  down = false;
  hostGet.mockReset();
  const host = createDevHost();
  setEveHost({ ...host, api: { ...host.api, get: hostGet, post: async <T,>() => ({ token: "t", expiresIn: 300 }) as T } });
  vi.stubGlobal("fetch", async (url: string) => {
    if (down) throw new TypeError("Failed to fetch");
    return Response.json(url.includes("/route") ? route : { live: true, gates: [] });
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useWatchedRoute.getState().setRoute({ stops: ["Jita", "Perimeter"], highSec: true, avoidCamps: true, wormholes: false, avoid: [] });
});
afterEach(() => document.body.replaceChildren());

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

async function mount(page: ReactNode): Promise<HTMLElement> {
  const element = document.createElement("div");
  document.body.append(element);
  act(() => createRoot(element).render(<QueryClientProvider client={client}>{page}</QueryClientProvider>));
  await settle();
  return element;
}

async function stopService(): Promise<void> {
  down = true;
  await act(() => client.refetchQueries());
  await settle();
}

it("a interface diz que o serviço caiu e para de dizer que a rota está livre", async () => {
  setAddonPages(createDevPages({ addon: "eve-gates", role: "interface" }));
  const page = await mount(<EveGatesView />);
  expect(page.textContent).toContain(CLEAR);
  expect(page.textContent).toContain("Nenhuma nave destruída em portões");
  await stopService();
  expect(page.textContent).toContain("está fora do ar");
  expect(page.textContent).not.toContain(CLEAR);
  expect(page.textContent).not.toContain("Nenhuma nave destruída em portões");
  // A API do NextParty não recebe nada no lugar do serviço.
  expect(hostGet).not.toHaveBeenCalled();
});

it("o painel sobre o jogo também", async () => {
  setAddonPages(createDevPages({ addon: "eve-gates", role: "panel", panel: "rota" }));
  const panel = await mount(<RoutePanel />);
  setAddonPages(createDevPages({ addon: "eve-gates", role: "background" }));
  await mount(<RouteWatch />);
  await settle();
  expect(panel.textContent).toContain(CLEAR);
  await stopService();
  await settle();
  expect(panel.textContent).toContain("está fora do ar");
  expect(panel.textContent).not.toContain(CLEAR);
});
