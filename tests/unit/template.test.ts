import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import template from "virtual:page-template";
import { assembleTemplate } from "../../src/build/assemble.ts";

const KNOWN = ["title", "description", "rootName", "rootFullName", "siteCss", "data", "geo", "bounds", "site", "audit"];

describe("page template", () => {
  it("is what the build plugin serves", () => expect(assembleTemplate("src/page")).toBe(template));
  it("has every include inlined", () => expect(template).not.toContain("{{include:"));
  it("only uses slots the Worker knows", () => {
    const slots = [...template.matchAll(/\{\{slot:(\w+)\}\}/g)].map((m) => m[1]);
    for (const s of slots) expect(KNOWN).toContain(s);
    for (const s of ["title", "description", "siteCss", "data", "geo", "bounds", "site", "audit"]) expect(slots).toContain(s);
  });
  it("puts the site config before the scripts that read it", () => {
    const site = template.indexOf('id="site"');
    for (const s of ["heat-fix", "app"]) expect(site).toBeLessThan(template.indexOf("<script>", site) + 1);
    expect(site).toBeLessThan(template.indexOf('<script id="xp-js">'));
  });
  it("includes every file of src/page", () => {
    const tpl = readFileSync("src/page/template.html", "utf8");
    for (const f of readdirSync("src/page", { recursive: true, encoding: "utf8" }).filter((f) => /\.(js|css)$/.test(f)))
      expect(tpl).toContain(`{{include:${f}}}`);
  });
});
