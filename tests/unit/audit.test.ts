import { describe, expect, it } from "vitest";
import { MAX_LEADS, MAX_PROBLEMS, trimAudit } from "../../scripts/audit-import.ts";
import { validateSite } from "../../src/schema/validate.ts";
import { compile, render } from "../../src/worker/render.ts";
import { files } from "./fixture.ts";

/** A family-search-audit export (format 1) for fixture people; everything is invented. */
export function demoAudit(over: Record<string, unknown> = {}) {
  const person = (score: number, extra: Record<string, unknown> = {}) => ({
    score, label: score >= 9 ? "Proven" : score >= 5 ? "Probable" : "Weak",
    document: Math.min(4, score / 2.5), consistency: Math.min(4, score / 2.5), link: Math.min(2, score / 5),
    line: 0.6, generation: 3, parentsNamed: [], partial: false,
    problems: [{ severity: "error", code: "age-parent-young", message: "Father only 5 years old at the birth." }],
    leads: [{ title: "Find the baptism of Otávio Ventura", why: "No record documents the birth.", priority: 1,
              url: "https://www.familysearch.org/search/record/results?q.givenName=Ot%C3%A1vio" }],
    ...extra,
  });
  return {
    version: 1, tool: "fsaudit 0.3.0", created: "2026-12-17T10:00:00", mode: "tree", root: "DEMO-A00",
    people: { "DEMO-A04": person(9.5), "DEMO-A05": person(4.0), ...over },
  };
}

const run = (audit: unknown) => validateSite({ ...files(), audit: JSON.stringify(audit) }, new Date("2026-12-17"));

describe("audit key", () => {
  it("a valid audit of fixture people passes without warnings", () => expect(run(demoAudit())).toEqual([]));

  it("is optional: no audit, no audit issues", () =>
    expect(validateSite(files(), new Date("2026-12-17")).filter((i) => i.where.startsWith("audit"))).toEqual([]));

  it("rejects another format version and scores out of range", () => {
    expect(run({ ...demoAudit(), version: 2 }).some((i) => i.level === "error" && i.where === "audit.version")).toBe(true);
    const bad = demoAudit({ "DEMO-A06": { ...demoAudit().people["DEMO-A04"], score: 11 } });
    expect(run(bad).some((i) => i.level === "error" && i.where.startsWith("audit.people.DEMO-A06"))).toBe(true);
  });

  it("a score above the sum of its parts is an error", () => {
    const p = { ...demoAudit().people["DEMO-A04"], score: 9.5, document: 1, consistency: 1, link: 0 };
    expect(run(demoAudit({ "DEMO-A04": p })).map((i) => i.message)).toContain("score is above the sum of its parts");
  });

  it("a score rounded half up to one decimal is not above its parts", () => {
    // fsaudit rounds the score (3.25 -> 3.3) but keeps the parts exact
    const p = { ...demoAudit().people["DEMO-A04"], score: 3.3, document: 1, consistency: 1.75, link: 0.5 };
    expect(run(demoAudit({ "DEMO-A04": p })).map((i) => i.message)).not.toContain("score is above the sum of its parts");
    const over = { ...p, score: 3.4 };
    expect(run(demoAudit({ "DEMO-A04": over })).map((i) => i.message)).toContain("score is above the sum of its parts");
  });

  it("people who are not on the site are a warning, counted", () => {
    const w = run(demoAudit({ "DEMO-ZZZ": demoAudit().people["DEMO-A04"] })).filter((i) => i.level === "warning");
    expect(w.map((i) => i.message)).toEqual(["1 of 3 audited people are not in data: they will not show"]);
  });
});

describe("audit import", () => {
  it("keeps site people only and caps problems and leads", () => {
    const many = {
      ...demoAudit().people["DEMO-A04"],
      problems: Array.from({ length: 9 }, (_, i) => ({ severity: "warning", code: `c${i}`, message: `m${i}` })),
      leads: Array.from({ length: 7 }, (_, i) => ({ title: `t${i}`, why: "long text", priority: 1, url: "https://example.org/" })),
    };
    const { audit, kept, dropped } = trimAudit(demoAudit({ "DEMO-A04": many, "DEMO-ZZZ": many }), new Set(["DEMO-A04", "DEMO-A05"]));
    expect([kept, dropped]).toEqual([2, 1]);
    expect(audit.people["DEMO-A04"].problems).toHaveLength(MAX_PROBLEMS);
    expect(audit.people["DEMO-A04"].leads).toHaveLength(MAX_LEADS);
    expect(audit.people["DEMO-A04"].leads[0]).not.toHaveProperty("why");
  });

  it("refuses something that is not an fsaudit export", () => expect(() => trimAudit({ people: {} }, new Set())).toThrow());
});

describe("audit slot", () => {
  const vars = { SITE_TITLE: "T", SITE_DESCRIPTION: "D", ROOT_NAME: "A", ROOT_FULL_NAME: "A B", PALETTE: '["#000000"]' };
  const content = { data: "{}", geo: "{}", bounds: "{}", site: JSON.stringify({ text: {}, map: {} }) };
  it("is null when the site has no audit", () => expect(render(compile("{{slot:audit}}"), content, vars)).toBe("null"));
  it("cannot close its script tag", () => {
    const html = render(compile("{{slot:audit}}"), { ...content, audit: JSON.stringify({ m: "</script><script>x()</script>" }) }, vars);
    expect(html).not.toMatch(/<\/script/i);
  });
});
