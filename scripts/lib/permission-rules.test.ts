import { describe, expect, it } from "vitest";
import { comparePermissions } from "./permission-rules.ts";

const source = (code: string) => ({ path: "addons/x/src/a.ts", code });

describe("comparePermissions", () => {
  it("acha o uso pelas funções do host, e o log do jogo pelo segundo argumento da leitura", () => {
    const code = "const logs = desktopEveLogs();\nconst chat = await logs.read(channels, attacked || depleted);";
    expect(comparePermissions([], [source(code)], false).missing.map((finding) => finding.permission)).toEqual(["game.chatLogs", "game.gameLogs"]);
    // Só os canais: nada do log do jogo.
    const chatOnly = "const logs = desktopEveLogs();\nawait logs.read(channels);";
    expect(comparePermissions(["game.chatLogs"], [source(chatOnly)], false)).toEqual({ missing: [], unused: [], forbidden: [] });
  });

  it("avisa do que sobra no manifesto e não conta nome citado em comentário", () => {
    const report = comparePermissions(["game.windows", "shortcuts", "overlay"], [source("// desktopEveClients abre a janela\n/* desktopEveScan */")], true);
    expect(report.missing).toEqual([]);
    expect(report.unused).toEqual(["game.windows", "shortcuts"]);
  });

  it("recusa chegar ao app por fora do host", () => {
    expect(comparePermissions([], [source("window.nextpartyDesktop.eveLogs.read([])")], false).forbidden).toHaveLength(1);
    expect(comparePermissions([], [source("eveHost().desktop.eveScan()")], false).forbidden).toHaveLength(1);
  });

  it("o atalho do addon pelo nome pede a permissão dos atalhos", () => {
    const report = comparePermissions([], [source('desktopAddonShortcut("route")?.listen(keys, onPress)')], false);
    expect(report.missing.map((finding) => finding.permission)).toEqual(["shortcuts"]);
  });

  it("o atalho da área de transferência pede as duas permissões", () => {
    const report = comparePermissions(["shortcuts"], [source("desktopEveScan()?.listen(keys, false, onText)")], false);
    expect(report.missing.map((finding) => finding.permission)).toEqual(["clipboard.onShortcut"]);
  });
});
