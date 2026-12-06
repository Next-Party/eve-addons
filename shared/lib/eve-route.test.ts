import { describe, expect, it } from "vitest";
import { readWatchedRoute } from "./eve-route";

describe("readWatchedRoute", () => {
  it("lê a rota guardada e recusa o que veio estragado", () => {
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"], highSec: false }))).toEqual({ stops: ["Jita", "Amarr"], highSec: false });
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"] }))).toEqual({ stops: ["Jita", "Amarr"], highSec: true });
    for (const raw of [null, "{estragado", "[]", JSON.stringify({ stops: ["Jita"] }), JSON.stringify({ stops: ["Jita", ""] })]) expect(readWatchedRoute(raw)).toBeNull();
  });
});
