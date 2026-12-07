import { beforeEach, describe, expect, it } from "vitest";
import { toggleEveClients, useEveClients } from "./eve-clients";

describe("toggleEveClients", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useEveClients.setState({ on: false });
  });

  it("o atalho liga e desliga o mesmo valor da interface, e guarda para as outras páginas", () => {
    toggleEveClients();
    expect(useEveClients.getState().on).toBe(true);
    expect(window.localStorage.getItem("nextparty.eve-clients-on.v1")).toBe("on");
    toggleEveClients();
    expect(useEveClients.getState().on).toBe(false);
    expect(window.localStorage.getItem("nextparty.eve-clients-on.v1")).toBe("off");
  });
});
