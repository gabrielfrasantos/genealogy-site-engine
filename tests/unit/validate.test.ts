import { describe, expect, it } from "vitest";
import { hasErrors, validateSite, type Issue } from "../../src/schema/validate.ts";
import { migrateData } from "../../src/lib/migrate.ts";
import { files } from "./fixture.ts";

type Mut = (d: any, s: any, v: Record<string, string>) => void;
function run(mut: Mut, now = new Date("2026-12-17")) {
  const f = files();
  const d = JSON.parse(f.data);
  const s = JSON.parse(f.site);
  const v = { ...f.vars };
  mut(d, s, v);
  return validateSite({ ...f, data: JSON.stringify(d), site: JSON.stringify(s), vars: v }, now);
}
const errors = (issues: Issue[]) => issues.filter((i) => i.level === "error").map((i) => i.message);
const warnings = (issues: Issue[]) => issues.filter((i) => i.level === "warning").map((i) => i.message);
const idx = (d: any, name: string) => d.people.findIndex((p: any) => p[1] === name);

describe("the fixture", () => {
  it("is valid, without warnings", () => expect(run(() => {})).toEqual([]));
});

describe("photos", () => {
  const ok = "data:image/png;base64,iVBORw0KGgo=";
  it("a photo of someone not in data warns", () =>
    expect(warnings(run((d) => (d.photos = { "DEMO-ZZ99": ok })))).toContainEqual(expect.stringContaining("no person with this id")));
  it("a photo of a living person warns", () =>
    expect(warnings(run((d) => (d.photos = { [d.people[d.people.findIndex((p: any) => p[3])][0]]: ok })))).toContainEqual(expect.stringContaining("marked living")));
  it("a photo that is not an image data URL is an error", () =>
    expect(errors(run((d) => (d.photos = { [d.people[1][0]]: "https://example.org/x.jpg" })))).toContainEqual(expect.stringContaining("data URL")));
  it("a large photo warns", () =>
    expect(warnings(run((d) => (d.photos = { [d.people[1][0]]: ok + "A".repeat(70_000) })))).toContainEqual(expect.stringContaining("keep portraits small")));
});

describe("missing parents", () => {
  it("father that does not exist", () =>
    expect(errors(run((d) => (d.people[idx(d, "Otávio Ventura")][5] = 999)))).toContainEqual(expect.stringContaining("father 999 is missing")));
  it("own parent", () => expect(errors(run((d) => (d.people[2][6] = 2)))).toContain("is their own parent"));
  it("stale path after a parent link is removed", () =>
    expect(warnings(run((d) => (d.people[idx(d, "Otávio Ventura")][5] = -1)))).toContainEqual(expect.stringContaining("no longer leads here")));
  it("a path that leads to the person, but by another line than their children's paths", () =>
    expect(warnings(run((d) => {
      const i = idx(d, "Inácio Arantes");
      const other = d.people.find((p: any) => p[5] === i && p[10] + "F" !== d.people[i][10]);
      d.people[i][10] = other[10] + "F";
      d.people[i][4] = d.people[i][10].length + 1;
    }))).toContainEqual(expect.stringContaining("does not extend the path")));
  it("a father recorded as a woman is a warning", () =>
    expect(warnings(run((d) => (d.people[idx(d, "Otávio Ventura")][2] = "F")))).toContainEqual(expect.stringContaining("is recorded as F")));
});

describe("impossible dates", () => {
  const born = (d: any, name: string, y: number) => {
    const p = d.people[idx(d, name)];
    p[13].find((e: any) => e[0] === "B" || e[0] === "C")[1] = y;
    p[7] = y;
  };
  it("parent born after the child", () =>
    expect(errors(run((d) => born(d, "Aurélio Ventura", 1940)))).toContainEqual(expect.stringMatching(/born 1931, but father .* was born 1940/)));
  it("born after the mother's death", () =>
    expect(errors(run((d) => born(d, "Inês Moreira", 1990)))).toContainEqual(expect.stringMatching(/after mother .* died \(1950\)/)));
  it("died before being born", () =>
    expect(errors(run((d) => (d.people[idx(d, "Augusta Pires")][13].find((e: any) => e[0] === "D")[1] = 1890)))).toContain("died 1890 before being born 1905"));
  it("a year in the future", () =>
    expect(errors(run((d) => (d.people[idx(d, "Augusta Pires")][13][0][1] = 2030)))).toContainEqual(expect.stringContaining("in the future")));
  it("a living person with a death", () =>
    expect(errors(run((d) => (d.people[idx(d, "Augusta Pires")][3] = 1)))).toContain("marked living but has a death or burial"));
  it("an estimated birth only warns", () =>
    expect(errors(run((d) => {
      const p = d.people[idx(d, "Rufino Teles")];
      p[13] = p[13].filter((e: any) => e[0] !== "B");
      p[7] = 1950;
    }))).toEqual([]));
  it("an unlikely age warns", () =>
    expect(warnings(run((d) => born(d, "Aurélio Ventura", 1923)))).toContainEqual(expect.stringMatching(/was 8 at the birth/)));
});

describe("broken references", () => {
  it("document attached to someone who does not exist", () =>
    expect(errors(run((d) => d.docs[0][5].push(500)))).toContainEqual(expect.stringContaining("person 500, who does not exist")));
  it("document from an archive that does not exist", () =>
    expect(errors(run((d) => (d.docs[0][2] = 99)))).toContainEqual(expect.stringContaining("archive 99")));
  it("event at a place that does not exist", () =>
    expect(errors(run((d) => (d.people[idx(d, "Augusta Pires")][13][0][2] = 99)))).toContainEqual(expect.stringContaining("place 99 does not exist")));
  it("unknown document kind", () => expect(errors(run((d) => (d.docs[0][4] = "z")))).toContain("unknown document kind"));
  it("map point for a person who does not exist", () =>
    expect(errors(run((d) => (d.pts[0][3] = 500)))).toContainEqual(expect.stringContaining("person 500")));
  it("note for an id that is not in the data", () =>
    expect(warnings(run((_, s) => (s.notable["DEMO-ZZZ"] = ["a", "b"])))).toContain("no person with this id in data: the note will not show"));
});

describe("site config", () => {
  it("as many regions as colours", () =>
    expect(errors(run((_, __, v) => (v.PALETTE = '["#000000"]')))).toContainEqual(expect.stringContaining("5 regions but 1 colours")));
  it("a colour for every region used", () =>
    expect(errors(run((d, s, v) => (v.PALETTE = '["#000000","#000000","#000000","#000000"]', (s.text.pt.regions = s.text.en.regions = ["a", "b", "c", "d"]))))).toContainEqual(expect.stringContaining("has no colour")));
  it("a bad era pattern", () => expect(errors(run((_, s) => (s.eras[0].re = "(")))).toContainEqual(expect.stringContaining("not a valid regular expression")));
  it("a default era that does not exist", () => expect(errors(run((_, s) => (s.defaultEra = "nope")))).toContain('"nope" is not an era id'));
  it("an era that ends before it starts", () => expect(errors(run((_, s) => (s.eras[0].b = 1000)))).toContainEqual(expect.stringContaining("after it ends")));
  it("a map label without text", () => expect(errors(run((_, s) => s.map.labels.push(["@nope", 0, 0, ""])))).toContainEqual(expect.stringContaining('"@nope"')));
  it("a missing text", () => expect(hasErrors(run((_, s) => delete s.text.en.lede))).toBe(true));
  it("a bad palette", () => expect(errors(run((_, __, v) => (v.PALETTE = "red")))).toContainEqual(expect.stringContaining("PALETTE")));
  it("JSON that does not parse", () => {
    const f = files();
    expect(errors(validateSite({ ...f, geo: "{" }))).toContainEqual(expect.stringContaining("not valid JSON"));
  });
});

describe("migrateData", () => {
  it("adds the 15th field to 14-field rows", () => {
    const out = JSON.parse(migrateData(JSON.stringify({ people: [[..."abcdefghijklmn"]] })));
    expect(out.people[0]).toHaveLength(15);
    expect(out.people[0][14]).toBeNull();
  });
  it("leaves current data byte for byte", () => {
    const text = files().data;
    expect(migrateData(text)).toBe(text);
  });
  it("refuses anything else", () => expect(() => migrateData('{"people":[[1,2]]}')).toThrow());
});

describe("site.slv kinds", () => {
  it("accepts entries without a kind and with enslaved, indigenous or both", async () => {
    const { SiteSchema } = await import("../../src/schema/schemas.ts");
    const base = JSON.parse(files().site);
    for (const slv of [{ X: ["a", "b", "c"] }, { X: ["a", "b", "c", "indigenous"] }, { X: ["a", "b", "c", "both"] }])
      expect(SiteSchema.safeParse({ ...base, slv }).success).toBe(true);
    expect(SiteSchema.safeParse({ ...base, slv: { X: ["a", "b", "c", "other"] } }).success).toBe(false);
  });
});
