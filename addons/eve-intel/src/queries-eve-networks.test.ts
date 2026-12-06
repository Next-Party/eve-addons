import { describe, expect, it } from "vitest";
import { readInviteCode } from "./queries-eve-networks";

describe("readInviteCode", () => {
  it("lê o código do link inteiro ou sozinho", () => {
    expect(readInviteCode("https://nextpartyapp.com/app/eve?rede=abcd23efgh")).toBe("abcd23efgh");
    expect(readInviteCode("  ABCD23EFGH ")).toBe("abcd23efgh");
  });

  it("recusa o que não é convite", () => {
    expect(readInviteCode("https://nextpartyapp.com/app/eve")).toBeNull();
    expect(readInviteCode("curto")).toBeNull();
    expect(readInviteCode("abcd-23efgh")).toBeNull();
  });
});
