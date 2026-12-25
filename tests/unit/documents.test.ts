import { describe, expect, it } from "vitest";
import { decode } from "../../src/lib/data.ts";
import { undocumented, weaklyDocumented } from "../../src/lib/documents.ts";
import { family, raw } from "./fixture.ts";

describe("undocumented", () => {
  it("is empty when every deceased person has a document", () => expect(undocumented(family())).toEqual([]));
  it("lists a person no document names, and never the living", () => {
    const data = raw();
    const i = data.people.findIndex((p) => p[0] === "DEMO-A04");
    data.docs = data.docs.map((d) => [d[0], d[1], d[2], d[3], d[4], d[5].filter((x) => x !== i)]);
    expect(undocumented(decode(data))).toEqual(["DEMO-A04"]);
  });
  it("lists every deceased person when there are no documents", () => {
    const data = raw();
    data.docs = [];
    expect(undocumented(decode(data))).toHaveLength(data.people.filter((p) => !p[3]).length);
  });
});

describe("weaklyDocumented", () => {
  const withWeak = (weak: (people: number[]) => boolean) => {
    const data = raw();
    data.docs = data.docs.map((d) => (weak(d[5]) ? [d[0], d[1], d[2], d[3], d[4], d[5], 1] : d));
    return data;
  };
  it("is empty when no source is weak", () => expect(weaklyDocumented(family())).toEqual([]));
  it("lists a person whose sources are all weak", () => {
    const i = raw().people.findIndex((p) => p[0] === "DEMO-A04");
    expect(weaklyDocumented(decode(withWeak((p) => p.includes(i) && p.length === 1)))).toEqual(["DEMO-A04"]);
  });
  it("leaves out a person with one good source, and one with none", () => {
    const i = raw().people.findIndex((p) => p[0] === "DEMO-A04");
    const data = withWeak((p) => p.includes(i));
    data.docs.push(["Batismo", "", 0, -1, "b", [i]]);
    expect(weaklyDocumented(decode(data))).toEqual([]);
    data.docs = [];
    expect(weaklyDocumented(decode(data))).toEqual([]);
  });
});
