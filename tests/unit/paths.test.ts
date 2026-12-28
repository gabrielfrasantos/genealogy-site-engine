import { describe, expect, it } from "vitest";
import type { RawData } from "../../src/lib/data.ts";
import { consistentPaths, repairPaths } from "../../src/lib/paths.ts";
import { dataBlock } from "../../src/worker/render.ts";
import { files, raw } from "./fixture.ts";

const at = (d: RawData, name: string) => d.people.findIndex((p) => p[1] === name);

/** The rule of the tree (explorer.js): a parent is drawn when their path is the child's plus one step. */
function drawn(d: RawData): Set<number> {
  const seen = new Set([d.root]);
  for (const i of seen)
    for (const [step, k] of [["F", 5], ["M", 6]] as const) {
      const parent = d.people[i][k];
      if (parent >= 0 && d.people[parent][10] === d.people[i][10] + step) seen.add(parent);
    }
  return seen;
}

/** Inácio Arantes is reached by two lines. His father's link on the stored one is gone. */
function staleLine() {
  const d = raw();
  const i = at(d, "Inácio Arantes");
  const child = d.people.find((p) => p[5] === i && p[10] + "F" === d.people[i][10])!;
  child[5] = -1;
  return d;
}
/** His path follows one line, and his parents' paths the other. Every path is valid. */
function mixedLines() {
  const d = raw();
  const i = at(d, "Inácio Arantes");
  const other = d.people.find((p) => p[5] === i && p[10] + "F" !== d.people[i][10])!;
  d.people[i][10] = other[10] + "F";
  d.people[i][4] = d.people[i][10].length + 1;
  return d;
}

describe("paths", () => {
  it("leaves healthy data as it is, byte for byte", () => {
    const d = raw();
    expect(repairPaths(d)).toBe(0);
    expect(d).toEqual(raw());
    const text = files().data;
    expect(dataBlock(text)).toBe(text);
  });

  for (const [name, broken] of [["a parent link was removed", staleLine], ["two lines are mixed", mixedLines]] as const)
    it(`draws everybody when ${name}`, () => {
      const d = broken();
      const before = drawn(d);
      const all = consistentPaths(d.people, d.root);
      expect(before.size).toBeLessThan(all.size);
      const kept = [...before].map((i) => [i, d.people[i][10]]);

      const fixed = JSON.parse(dataBlock(JSON.stringify(d))) as RawData;
      expect(drawn(fixed).size).toBe(all.size);
      for (const i of all.keys()) expect(fixed.people[i][4]).toBe(fixed.people[i][10].length + 1);
      for (const [i, path] of kept) expect(fixed.people[i as number][10]).toBe(path);
      expect(new Set(all.values()).size).toBe(all.size);
    });

  it("ends when somebody is their own ancestor", () => {
    const d = raw();
    d.people[at(d, "Inácio Arantes")][5] = d.root;
    expect(repairPaths(d)).toBeGreaterThanOrEqual(0);
  });

  it("does not touch people the root does not descend from, or data without people", () => {
    const d = raw();
    const paths = consistentPaths(d.people, d.root);
    for (const [i, p] of d.people.entries()) if (p[12]) expect(paths.has(i)).toBe(false);
    expect(dataBlock("{}")).toBe("{}");
  });
});
