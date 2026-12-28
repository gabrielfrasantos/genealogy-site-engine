/** Ancestors by more than one line: badge, legend and "Descends through" agree with src/lib. */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { decode, type RawData } from "../../src/lib/data.ts";
import { linesTo } from "../../src/lib/generations.ts";
import { expectNoErrors, open } from "./helpers.ts";

const raw = JSON.parse(readFileSync("fixtures/demo-family/data.json", "utf8")) as RawData;
const fam = decode(raw);
const repeated = raw.people.map((p, i) => ({ i, id: p[0], lines: linesTo(fam, p[0]) })).filter((x) => x.lines.length > 1);

test.use({ viewport: { width: 1440, height: 900 } });

test("badge, legend and lines of repeated ancestors", async ({ page }) => {
  const errors = await open(page);
  expect(repeated.length).toBeGreaterThan(0);
  for (const { i, lines } of repeated)
    for (const text of await page.locator(`#xpNodes .xn[data-i="${i}"] .xc-rep text`).allTextContents()) expect(text).toBe(`×${lines.length}`);
  // Zoomed out, the tree hides the names of small cards but not the number in the badge.
  await expect(page.locator("#xpNodes .xc-rep text").first()).toBeVisible();
  const btn = page.locator("#repBtn");
  await expect(btn).toContainText("Repetidos");
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#explorer")).toHaveClass(/rep-on/);
  await btn.click();

  for (const { i, lines } of repeated) {
    await page.evaluate((n) => (window as unknown as { __xp: { select(i: number): void } }).__xp.select(n), i);
    const box = page.locator("#xpPanel .xp-rep");
    const kids = [...new Set(lines.map((l) => fam.people[l.at(-2)!].n))];
    await expect(box.locator("[data-rep]")).toHaveCount(kids.length);
    for (const k of kids) await expect(box.locator("dd")).toContainText(k);
    await box.locator("summary").click();
    const shown = await box.locator("li span").allTextContents();
    expect(shown.sort()).toEqual(lines.map((l) => l.slice(1, -1).map((id) => fam.people[id].n).join(" → ")).sort());
  }
  await page.locator('.lang button[data-lang="en"]').click();
  await expect(page.locator("#xpPanel .xp-rep")).toContainText("Descends through");
  await expect(btn).toContainText("Repeated");
  const kid = page.locator("#xpPanel [data-rep]").first();
  const name = await kid.evaluate((e) => e.firstChild!.textContent!);
  await kid.click();
  await expect(page.locator("#xpPName")).toHaveText(name);
  await expectNoErrors(errors);
});

test("someone with a single line has no list", async ({ page }) => {
  await open(page);
  await page.locator("#xpNodes .xn:not(.rep):not(.sel)").first().click();
  await expect(page.locator("#xpPanel .xp-id")).toBeVisible();
  await expect(page.locator("#xpPanel .xp-rep")).toHaveCount(0);
});

test("a site without repeated ancestors shows none of it", async ({ page }) => {
  // Cut every line but the first to each repeated ancestor, by removing the later child's link to them.
  await page.route("/", async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/(<script[^>]*id="data"[^>]*>)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
      const data = JSON.parse(json) as RawData;
      const seen = new Set<number>();
      for (const p of data.people)
        for (const k of [5, 6] as const) {
          const parent = p[k];
          if (parent == null || parent < 0) continue;
          if (seen.has(parent)) p[k] = -1;
          else seen.add(parent);
        }
      const cut = decode(data);
      expect(data.people.every((p) => linesTo(cut, p[0]).length <= 1)).toBe(true);
      return open + JSON.stringify(data).replace(/</g, "\\u003c") + close;
    });
    await route.fulfill({ response: res, body: html });
  });
  const errors = await open(page);
  await expect(page.locator("#xpNodes .xn").first()).toBeVisible();
  await expect(page.locator("#repBtn, .xc-rep, .xp-rep")).toHaveCount(0);
  await expectNoErrors(errors);
});
