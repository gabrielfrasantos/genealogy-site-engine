import { describe, expect, it } from "vitest";
import { childrenOf, eraFlows, eraMembers } from "../../src/lib/eras.ts";
import { placeNamer, regionOfPlace } from "../../src/lib/places.ts";
import { byName, family, site } from "./fixture.ts";

const f = family();
const eras = site().eras;
const members = eraMembers(f, eras);
const names = (ids: string[]) => ids.map((id) => f.people[id].n);

describe("eraMembers", () => {
  it("takes people born in the era's years and places, oldest first", () => {
    expect(names(members.ilhas)).toEqual(["Gaspar Quaresma", "Isabel Dutra", "Damião Quaresma"]);
    expect(names(members.reino)).toEqual(["Baltasar Ventura", "Caetano Ventura", "Domingos Ventura", "Manuel Ventura", "Joana Rebelo", "Aurélio Ventura"]);
  });
  it("leaves out the living and people without a birth year", () => {
    const all = Object.values(members).flat();
    for (const id of all) expect(f.people[id].L).toBe(0);
    expect(all).not.toContain(byName("Ana Esméria Teles").id);
  });
  it("uses the estimated birth year when there is no record", () => expect(names(members.minas)).toContain("Rufino Teles"));
  it("respects the era's years", () => {
    for (const era of eras)
      for (const id of members[era.id]) {
        const y = f.people[id].e.find((e) => e.c === "B" || e.c === "C")?.y ?? f.people[id].by!;
        expect(y).toBeGreaterThanOrEqual(era.a);
        expect(y).toBeLessThanOrEqual(era.b);
      }
  });
});

describe("eraFlows", () => {
  const kids = childrenOf(f);
  it("counts parents → children between regions", () => {
    const flows = eraFlows(f, members.reino, kids);
    expect(flows.map((x) => `${x.a}→${x.b} ${x.n}`).sort()).toEqual(["Leiria→São Paulo 1", "Lisboa→Porto 1", "Porto→Leiria 1"]);
    expect(flows.find((x) => x.a === "Leiria")).toMatchObject({ oa: 3, ob: 0 });
  });
  it("is empty when nobody moved", () => expect(eraFlows(f, [], kids)).toEqual([]));
  it("sorts the biggest flows first", () => {
    const flows = eraFlows(f, members.minas, kids);
    expect(flows.map((x) => x.n)).toEqual([...flows.map((x) => x.n)].sort((a, b) => b - a));
  });
});

describe("places", () => {
  it("names the region of a place, the island for the Azores", () => {
    expect(regionOfPlace("Vila Serena, Minas Gerais, Brazil")).toBe("Minas Gerais");
    expect(regionOfPlace("Santo Amaro do Vento, Horta, Faial, Azores, Portugal")).toBe("Faial");
    expect(regionOfPlace("Brazil")).toBe("");
  });
  it("translates place names in order, only in Portuguese", () => {
    const pt = placeNamer([["\\bAzores\\b", "g", "Açores"], ["\\bBrazil\\b", "g", "Brasil"]]);
    expect(pt("Faial, Azores, Portugal / Brazil", "pt")).toBe("Faial, Açores, Portugal / Brasil");
    expect(pt("Azores", "en")).toBe("Azores");
  });
});
