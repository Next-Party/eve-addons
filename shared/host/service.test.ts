import { beforeEach, expect, it, vi } from "vitest";
import type { EveHost } from "./index";

/** Cada teste com o módulo zerado: o token fica guardado nele. */
async function setup(post: () => unknown) {
  vi.resetModules();
  const [{ setEveHost }, { setAddonPages }, { ApiError }, { readService }] = await Promise.all([import("./index"), import("./pages"), import("./api"), import("./service")]);
  const host = { get: vi.fn((path: string) => Promise.resolve(`antiga:${path}`)), post: vi.fn(async () => post()) };
  setEveHost({ api: host, locale: () => "pt-BR" } as unknown as EveHost);
  setAddonPages({ addon: "eve-gates" } as never);
  return { host, readService, notFound: () => new ApiError(404, "not_found", "não") };
}
const granted = () => ({ token: "abc", expiresIn: 300 });
const network = vi.fn<typeof fetch>();

beforeEach(() => {
  network.mockReset();
  vi.stubGlobal("fetch", network);
  vi.useFakeTimers({ toFake: ["Date"], now: 0 });
});

it("fala direto com o serviço, com um token só para várias leituras, sem cookie", async () => {
  const { host, readService } = await setup(granted);
  network.mockImplementation(async () => Response.json({ live: true }));
  expect(await Promise.all([readService("gate-camps"), readService("route?from=A")])).toEqual([{ live: true }, { live: true }]);
  expect(host.post.mock.calls).toEqual([["/api/v1/me/eve/token", { addon: "eve-gates" }]]);
  expect(host.get).not.toHaveBeenCalled();
  const [url, init] = network.mock.calls[0]!;
  expect(url).toBe("/api/v1/gate-camps");
  expect(init).toMatchObject({ credentials: "omit", headers: { Authorization: "Bearer abc" } });
  // Perto de vencer, pede outro.
  vi.setSystemTime(260_000);
  await readService("gate-camps");
  expect(host.post).toHaveBeenCalledTimes(2);
});

it("NextParty que ainda não conhece o serviço: segue pelas rotas antigas", async () => {
  let refuse: () => unknown = () => undefined;
  const { host, readService, notFound } = await setup(() => refuse());
  refuse = () => {
    throw notFound();
  };
  expect(await readService("nearby?system=Jita")).toBe("antiga:/api/v1/me/eve/nearby?system=Jita");
  await readService("nearby?system=Jita");
  expect(host.post).toHaveBeenCalledTimes(1);
  expect(network).not.toHaveBeenCalled();
  vi.setSystemTime(5 * 60_000);
  refuse = granted;
  network.mockImplementation(async () => Response.json([]));
  expect(await readService("nearby?system=Jita")).toEqual([]);
});

it.each([
  ["parado", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["lento demais", () => Promise.reject(new DOMException("prazo", "TimeoutError"))],
  ["com a página de erro do proxy", () => Promise.resolve(new Response("<html>502</html>", { status: 502 }))],
  ["respondendo outra coisa", () => Promise.resolve(Response.json(null, { status: 500 }))],
])("serviço %s: diz que está fora do ar e não pesa no NextParty", async (_name, answer) => {
  const { host, readService } = await setup(granted);
  network.mockImplementation(answer);
  await expect(readService("gate-camps")).rejects.toMatchObject({ name: "ApiError", status: 503, code: "eve_service_down", message: expect.stringContaining("fora do ar") });
  expect(host.get).not.toHaveBeenCalled();
  expect(host.post).toHaveBeenCalledTimes(1);
});

it("a recusa do serviço chega com o texto dele", async () => {
  const { readService } = await setup(granted);
  network.mockImplementation(async () => Response.json({ code: "unknown_system", message: "Sistema não encontrado." }, { status: 400 }));
  await expect(readService("route?from=X")).rejects.toMatchObject({ status: 400, code: "unknown_system", message: "Sistema não encontrado." });
});

it("token recusado é trocado uma vez, e nunca logo depois de emitido", async () => {
  const { host, readService } = await setup(granted);
  network.mockImplementation(async () => Response.json({ code: "unauthorized", message: "Venceu." }, { status: 401 }));
  await expect(readService("gate-camps")).rejects.toMatchObject({ status: 401 });
  expect([host.post.mock.calls.length, network.mock.calls.length]).toEqual([1, 1]);
  vi.setSystemTime(61_000);
  await expect(readService("gate-camps")).rejects.toMatchObject({ status: 401 });
  expect([host.post.mock.calls.length, network.mock.calls.length]).toEqual([2, 3]);
});
