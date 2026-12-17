import { describe, expect, it } from "vitest";
import { buildIndex, fold, searchDocs } from "../../src/lib/search.ts";
import { placeNamer } from "../../src/lib/places.ts";
import { family, site } from "./fixture.ts";

const f = family();
const toPt = placeNamer(site().placeNamesPt);
const index = buildIndex(f, {}, (s) => toPt(s, "pt"));
const titles = (hits: number[]) => hits.map((i) => f.docs[i].t);

describe("fold", () => {
  it("drops accents and case", () => expect(fold("São JOÃO Açores")).toBe("sao joao acores"));
});

describe("searchDocs", () => {
  it("finds everything with no query", () => expect(searchDocs(f, index, {})).toHaveLength(f.docs.length));
  it("ignores accents and case in the query", () => {
    expect(searchDocs(f, index, { q: "INVENTARIO" })).toEqual(searchDocs(f, index, { q: "inventário" }));
    expect(titles(searchDocs(f, index, { q: "inventario" }))).toContain("Inventário de Inácio Arantes, 1931");
  });
  it("needs every word", () => {
    const both = searchDocs(f, index, { q: "arantes inventario" });
    expect(titles(both)).toEqual(["Inventário de Inácio Arantes, 1931"]);
  });
  it("finds documents by a person's places, in Portuguese too", () => {
    const en = searchDocs(f, index, { q: "lisbon" });
    const pt = searchDocs(f, index, { q: "lisboa" });
    expect(en.length).toBeGreaterThan(0);
    expect(pt).toEqual(en);
  });
  it("filters by kind and archive", () => {
    const probate = searchDocs(f, index, { kind: "probate" });
    expect(probate.length).toBeGreaterThan(0);
    for (const i of probate) expect(f.docs[i].k).toBe("probate");
    const arch = f.docs[0].a;
    for (const i of searchDocs(f, index, { arch })) expect(f.docs[i].a).toBe(arch);
  });
  it("lists the nearest generations first", () => {
    const gens = searchDocs(f, index, {}).map((i) => Math.min(...f.docs[i].p.map((id) => f.people[id].g)));
    expect(gens).toEqual([...gens].sort((a, b) => a - b));
  });
  it("finds nothing for a word that is nowhere", () => expect(searchDocs(f, index, { q: "zzzz" })).toEqual([]));
});
