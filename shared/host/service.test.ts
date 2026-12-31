import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EveHost } from "./index";

/** Cada teste com o módulo zerado: o token fica guardado nele. */
async function setup(post: () => unknown) {
  vi.resetModules();
  const [{ setEveHost }, { setAddonPages }, { ApiError }, service] = await Promise.all([import("./index"), import("./pages"), import("./api"), import("./service")]);
  const host = { get: vi.fn((path: string) => Promise.resolve(`antiga:${path}`)), post: vi.fn(async (_path: string, _body?: unknown) => post()), delete: vi.fn(async (_path: string) => undefined) };
  setEveHost({ api: host, locale: () => "pt-BR" } as unknown as EveHost);
  setAddonPages({ addon: "eve-gates" } as never);
  return { host, ...service, notFound: () => new ApiError(404, "not_found", "não") };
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

it("os dados guardados só vão ao serviço quando quem hospeda diz que são dele", async () => {
  const before = await setup(granted);
  network.mockImplementation(async () => Response.json([]));
  expect(await before.eveData("get", "fits")).toBe("antiga:/api/v1/me/eve/fits");
  await before.eveData("delete", "fits/1");
  await before.eveData("post", "alert", { text: "Oi" });
  expect(before.host.delete.mock.calls).toEqual([["/api/v1/me/eve/fits/1"]]);
  expect(before.host.post.mock.calls.at(-1)).toEqual(["/api/v1/me/eve/alert", { text: "Oi" }]);
  expect(network).not.toHaveBeenCalled();
  // O mercado e os pilotos não têm dono: vão ao serviço assim que há token.
  await before.askEve("local", { names: ["Vex"] });
  expect(network.mock.calls[0]).toMatchObject(["/api/v1/local", { method: "POST", body: '{"names":["Vex"]}', headers: { "Content-Type": "application/json" } }]);

  network.mockReset();
  const { host, eveData } = await setup(() => ({ ...granted(), data: true }));
  network.mockImplementation(async () => new Response(null, { status: 204 }));
  expect(await eveData("delete", "fits/1")).toBeUndefined();
  expect(network.mock.calls[0]).toMatchObject(["/api/v1/fits/1", { method: "DELETE" }]);
  expect(host.delete).not.toHaveBeenCalled();
  // Fora do ar, nada é gravado em quem hospeda: seriam duas cópias.
  network.mockImplementation(async () => new Response("<html>502</html>", { status: 502 }));
  await expect(eveData("post", "fits", { eft: "x" })).rejects.toMatchObject({ code: "eve_service_down" });
  expect(host.post).toHaveBeenCalledTimes(1);
});

it("cada sala do mapa tem o token dela", async () => {
  const { host, eveData } = await setup(() => ({ ...granted(), data: true }));
  network.mockImplementation(async () => Response.json([]));
  for (const room of ["a", "b", "a"]) await eveData("get", `map/${room}`, undefined, room);
  expect(host.post.mock.calls.map(([, body]) => body)).toEqual([{ addon: "eve-gates", channel: "a" }, { addon: "eve-gates", channel: "b" }]);
});

describe("avisos", () => {
  const settle = () => vi.advanceTimersByTimeAsync(0);
  beforeEach(() => vi.useFakeTimers({ now: 0 }));

  it("continua de onde parou, recua fora do ar e para quando ninguém ouve", async () => {
    const { onServiceEvent } = await setup(granted);
    const pages: (() => Promise<Response>)[] = [
      async () => Response.json({ next: 5, events: [] }),
      async () => Response.json({ next: 7, events: [{ name: "eve.alert", payload: { id: "1" } }, { name: "outro", payload: null }] }),
      () => Promise.reject(new TypeError("fora")),
      () => Promise.reject(new TypeError("fora")),
    ];
    network.mockImplementation((_url, init) => pages.shift()?.() ?? new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("parou")))));
    const heard: unknown[] = [];
    const stop = onServiceEvent("eve.alert", (payload) => heard.push(payload));
    await settle();
    expect(heard).toEqual([{ id: "1" }]);
    expect(network.mock.calls.map(([url]) => url)).toEqual(["/api/v1/events", "/api/v1/events?after=5", "/api/v1/events?after=7"]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(network).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(network).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(network).toHaveBeenCalledTimes(5);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(network).toHaveBeenCalledTimes(5);
  });

  it("sem o serviço, pergunta só a cada 5 minutos", async () => {
    let refuse: () => unknown = () => undefined;
    const { host, onServiceEvent, notFound } = await setup(() => refuse());
    refuse = () => {
      throw notFound();
    };
    const stop = onServiceEvent("eve.alert", () => undefined);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(host.post).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(host.post).toHaveBeenCalledTimes(2);
    expect(network).not.toHaveBeenCalled();
    stop();
  });
});
