import { expect, it } from "vitest";
import { fitsToXml, readFitsFile, splitEft, xmlToFits } from "./eve-fit-file";

const VENTURE = `[Venture, Miner]
Nanofiber Internal Structure I
[Empty Low slot]

1MN Afterburner I
Medium Shield Extender I

Miner I, Fake Crystal
Miner I

[Empty Rig slot]

Hobgoblin I x2

Mining Drone I x1`;

it("várias builds coladas viram uma por cabeçalho, sem confundir com a vaga vazia", () => {
  const fits = splitEft(`lixo antes\n${VENTURE}\n\n\n[Rifter, PvP]\nDamage Control II\n`);
  expect(fits.map((fit) => fit.name)).toEqual(["Miner", "PvP"]);
  expect(fits[0]!.eft).toBe(VENTURE);
  expect(fits[1]!.eft).toBe("[Rifter, PvP]\nDamage Control II");
});

it("o EFT vira o XML do jogo, com cada bloco na vaga certa, drones e carga", () => {
  const xml = fitsToXml([{ name: "Miner", ship: "Venture", eft: VENTURE }]);
  expect(xml).toContain('<fitting name="Miner">');
  expect(xml).toContain('<shipType value="Venture"/>');
  expect(xml).toContain('<hardware slot="low slot 0" type="Nanofiber Internal Structure I"/>');
  expect(xml).toContain('<hardware slot="med slot 1" type="Medium Shield Extender I"/>');
  expect(xml).toContain('<hardware slot="hi slot 0" type="Miner I"/>');
  expect(xml).toContain('<hardware qty="2" slot="drone bay" type="Hobgoblin I"/>');
  expect(xml).toContain('<hardware qty="1" slot="cargo" type="Mining Drone I"/>');
  expect(xml).not.toContain("Empty");
});

it("o XML do jogo volta como EFT, e a ida e volta mantém as vagas", () => {
  const xml = fitsToXml([{ name: "A & B", ship: "Venture", eft: VENTURE }]);
  const [fit] = xmlToFits(xml);
  expect(fit!.name).toBe("A & B");
  expect(fit!.eft.split("\n")[0]).toBe("[Venture, A & B]");
  expect(fitsToXml([{ name: "A & B", ship: "Venture", eft: fit!.eft }])).toBe(xml);
});

it("sem vaga baixa, a média não vira baixa", () => {
  const [fit] = xmlToFits('<fittings><fitting name="X"><shipType value="Rifter"/><hardware slot="med slot 0" type="Stasis Webifier II"/></fitting></fittings>');
  expect(fitsToXml([{ name: "X", ship: "Rifter", eft: fit!.eft }])).toContain('slot="med slot 0" type="Stasis Webifier II"');
});

it("arquivo que não é do jogo não traz nada; texto vai pelo EFT", () => {
  expect(readFitsFile("<html><body>oi</body>")).toEqual([]);
  expect(readFitsFile("não é xml <")).toEqual([]);
  expect(readFitsFile(VENTURE)).toHaveLength(1);
});
