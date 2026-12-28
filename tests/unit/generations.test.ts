import { describe, expect, it } from "vitest";
import { generationCounts, generationOf, relationLabel, slotCounts, linesTo } from "../../src/lib/generations.ts";
import { family, site } from "./fixture.ts";
import type { Family } from "../../src/lib/data.ts";

const relPt = { root: "Ponto de partida", wife: "Esposa", pat: " (lado paterno)", mat: " (lado materno)" };
const relEn = { root: "Start", wife: "Wife", pat: " (father's side)", mat: " (mother's side)" };
const p = (path: string, s = "M") => ({ id: "x", path, s });

describe("relationLabel", () => {
  it("names the root and the spouse", () => {
    expect(relationLabel({ id: "r", path: "", s: "F" }, "r", "pt", relPt)).toBe("Ponto de partida");
    expect(relationLabel({ id: "s", path: "", s: "M", spouseOf: "r" }, "r", "en", relEn)).toBe("Wife");
  });
  it.each([
    ["F", "M", "Pai"],
    ["M", "F", "Mãe"],
    ["FM", "F", "Avó (lado paterno)"],
    ["MFF", "M", "Bisavô (lado materno)"],
    ["FFFF", "M", "Trisavô (lado paterno)"],
    ["FFFFM", "F", "Tetravó (lado paterno)"],
    ["FFFFFF", "M", "5º avô (lado paterno)"],
    ["MMMMMMM", "F", "6ª avó (lado materno)"],
  ])("pt %s %s → %s", (path, sex, label) => expect(relationLabel(p(path, sex), "r", "pt", relPt)).toBe(label));
  it.each([
    ["F", "M", "Father"],
    ["MF", "M", "Grandfather (mother's side)"],
    ["FFM", "F", "Great-grandmother (father's side)"],
    ["FFFF", "M", "2nd great-grandfather (father's side)"],
    ["F".repeat(12), "M", "10th great-grandfather (father's side)"],
    ["F".repeat(13), "M", "11th great-grandfather (father's side)"],
    ["F".repeat(14), "M", "12th great-grandfather (father's side)"],
    ["F".repeat(15), "M", "13th great-grandfather (father's side)"],
    ["F".repeat(23), "M", "21st great-grandfather (father's side)"],
    ["F".repeat(24), "M", "22nd great-grandfather (father's side)"],
    ["F".repeat(5), "F", "3rd great-grandmother (father's side)"],
  ])("en %s %s → %s", (path, sex, label) => expect(relationLabel(p(path, sex), "r", "en", relEn)).toBe(label));
  it("uses the site's own words for the spouse", () => {
    const f = family();
    const spouse = Object.values(f.people).find((x) => x.spouseOf)!;
    expect(relationLabel(spouse, f.root, "pt", site().text.pt.rel)).toBe("Marido");
  });
});

describe("generations", () => {
  it("counts from the root", () => {
    expect(generationOf("")).toBe(1);
    expect(generationOf("FMF")).toBe(4);
  });
  it("counts ancestors per generation against a full tree", () => {
    const counts = generationCounts(Object.values(family().people));
    expect(counts.slice(0, 4)).toEqual([
      { gen: 1, found: 1, slots: 1 },
      { gen: 2, found: 2, slots: 2 },
      { gen: 3, found: 4, slots: 4 },
      { gen: 4, found: 8, slots: 8 },
    ]);
    expect(counts.at(-1)).toEqual({ gen: 8, found: 1, slots: 128 });
    expect(counts.every((c) => c.found <= c.slots)).toBe(true);
  });
  it("matches the generation stored in the data", () => {
    for (const x of Object.values(family().people)) if (!x.spouseOf) expect(x.g).toBe(generationOf(x.path));
  });
});

describe("slotCounts", () => {
  it("counts a collapsed ancestor once per slot it fills", () => {
    const people = {
      R: { id: "R", f: "F", m: "M" },
      F: { id: "F", f: "A", m: "B" },
      M: { id: "M", f: "A", m: "C" },
      A: { id: "A", f: null, m: null },
      B: { id: "B", f: null, m: null },
      C: { id: "C", f: null, m: null },
    } as unknown as Family["people"];
    expect(slotCounts({ root: "R", people })).toEqual([
      { gen: 1, found: 1, slots: 1 },
      { gen: 2, found: 2, slots: 2 },
      { gen: 3, found: 4, slots: 4 },
    ]);
  });

  it("on the fixture, fills more slots than distinct ancestors (cousin marriage)", () => {
    const fam = family();
    const slots = slotCounts(fam).reduce((s, x) => s + x.found, 0);
    const distinct = generationCounts(Object.values(fam.people)).reduce((s, x) => s + x.found, 0);
    expect(slots).toBeGreaterThan(distinct);
  });
});

describe("linesTo", () => {
  it("finds every line to a repeated ancestor, and one line to the others", () => {
    const fam = family();
    const find = (name: string) => Object.values(fam.people).find((p) => p.n === name)!.id;
    const lines = linesTo(fam, find("Inácio Arantes"));
    expect(lines).toHaveLength(2);
    expect(new Set(lines.map((l) => l.join())).size).toBe(2);
    for (const l of lines) {
      expect(l[0]).toBe(fam.root);
      l.slice(1).forEach((id, i) => expect([fam.people[l[i]].f, fam.people[l[i]].m]).toContain(id));
    }
    expect(linesTo(fam, find("Benedita Lourenço"))).toHaveLength(1);
  });
});
