import { describe, expect, it } from "vitest";
import { birthOf, datePt, firstYear, lifeSpan } from "../../src/lib/dates.ts";

describe("datePt", () => {
  it.each([
    ["12 March 1850", "12 de março de 1850"],
    ["3 Feb 1902", "3 de fev de 1902"],
    ["21 Sep 1933", "21 de set de 1933"],
    ["21 Sept. 1933", "21 de set de 1933"],
    ["July 2015", "julho de 2015"],
    ["Nov 1912", "nov de 1912"],
    ["abt 1790", "c. 1790"],
    ["ABT 1790", "c. 1790"],
    ["before 1700", "antes de 1700"],
    ["AFT 1700", "depois de 1700"],
    ["from 1810 to 1820", "de 1810 a 1820"],
    ["between 1989 and 1990", "entre 1989 e 1990"],
    ["1850", "1850"],
    ["12 Foo 1850", "12 Foo 1850"],
    ["", ""],
  ])("%s → %s", (input, out) => expect(datePt(input)).toBe(out));
});

const ev = (c: string, y?: number) => ({ c, y });

describe("life span", () => {
  it("uses birth, else baptism, and death, else burial", () => {
    expect(lifeSpan({ L: 0, by: null, e: [ev("C", 1801), ev("U", 1870)] })).toBe("1801–1870");
    expect(lifeSpan({ L: 0, by: null, e: [ev("B", 1800), ev("C", 1801), ev("D", 1869), ev("U", 1870)] })).toBe("1800–1869");
  });
  it("falls back to the estimated birth year", () => expect(lifeSpan({ L: 0, by: 1790, e: [ev("D", 1850)] })).toBe("c. 1790–1850"));
  it("marks what is unknown", () => expect(lifeSpan({ L: 0, by: null, e: [ev("D", 1850)] })).toBe("?–1850"));
  it("says nothing for the living or the undated", () => {
    expect(lifeSpan({ L: 1, by: 1950, e: [ev("B", 1950)] })).toBeNull();
    expect(lifeSpan({ L: 0, by: null, e: [ev("M", 1900)] })).toBeNull();
  });
  it("ignores events without a year", () => expect(firstYear({ e: [ev("B"), ev("C", 1801)] }, ["B", "C"])).toBe(1801));
});

describe("birthOf", () => {
  const name = (i: number) => ["Lisbon, Portugal"][i];
  it("takes the first birth or baptism, with its place", () =>
    expect(birthOf({ by: null, e: [{ c: "C", y: 1801, p: 0 }] }, name)).toEqual({ y: 1801, s: "Lisbon, Portugal" }));
  it("uses the place label when there is no place", () =>
    expect(birthOf({ by: 1790, e: [{ c: "B", pl: "Somewhere" }] }, name)).toEqual({ y: 1790, s: "Somewhere" }));
  it("falls back to the estimate", () => expect(birthOf({ by: 1790, e: [] }, name)).toEqual({ y: 1790, s: "" }));
});
