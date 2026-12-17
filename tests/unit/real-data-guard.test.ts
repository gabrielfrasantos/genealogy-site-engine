import { describe, expect, it } from "vitest";
import { denyList, findHits, normalize } from "../../scripts/check-real-data.ts";
import { raw } from "./fixture.ts";

describe("real-data guard", () => {
  const deny = denyList([["DEMO-X01", "Josué da Selva Pradinho"], ["DEMO-X02", "Maria"]]);
  it("blocks full names, first + last and ids", () => {
    expect([...deny].sort()).toEqual(["demo-x01", "demo-x02", "josue da selva pradinho", "josue pradinho"]);
  });
  it("finds them whatever the accents and case", () => {
    expect(findHits("by JOSUÉ  DA SELVA PRADINHO", deny)).toEqual(["josue da selva pradinho"]);
    expect(findHits("see demo-x01", deny)).toEqual(["demo-x01"]);
  });
  it("matches whole words only", () => expect(findHits("josué pradinhos", deny)).toEqual([]));
  it("normalizes", () => expect(normalize("  Ção\n Á ")).toBe("cao a"));
  it("the fixture's ids cannot be real FamilySearch ids (those have no vowels)", () => {
    for (const p of raw().people) expect(p[0]).toMatch(/[AEIOU]/);
  });
});
