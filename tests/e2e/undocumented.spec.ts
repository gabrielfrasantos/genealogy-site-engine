/** The "no document" and "weak sources" marks. In the fixture everybody deceased has a good document, so documents are taken away or weakened here. */
import { expect, test, type Page } from "@playwright/test";
import { decode, type RawData } from "../../src/lib/data.ts";
import { undocumented, weaklyDocumented } from "../../src/lib/documents.ts";
import { expectNoErrors, open } from "./helpers.ts";

const BARE = ["DEMO-A04", "DEMO-A05"];
const WEAK = ["DEMO-A06"];
let expected: string[] = [];

/** Serve the page with its data changed. */
async function changeData(page: Page, change: (data: RawData, at: (id: string) => number) => void) {
  await page.route("**/", async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(/(<script[^>]*id="data"[^>]*>)([\s\S]*?)(<\/script>)/, (_m, a, json, b) => {
      const data = JSON.parse(json) as RawData;
      change(data, (id) => data.people.findIndex((p) => p[0] === id));
      return a + JSON.stringify(data).replace(/</g, "\\u003c") + b;
    });
    await route.fulfill({ response: res, body: html });
  });
}

const withoutDocuments = (page: Page) => changeData(page, (data, at) => {
  const gone = BARE.map(at);
  for (const d of data.docs) d[5] = d[5].filter((i) => !gone.includes(i));
  expected = undocumented(decode(data));
});

/** Every source of the WEAK people becomes weak; one of BARE has no document at all. */
const withWeakSources = (page: Page) => changeData(page, (data, at) => {
  const weak = WEAK.map(at), gone = at(BARE[0]);
  for (const d of data.docs) {
    d[5] = d[5].filter((i) => i !== gone);
    if (d[5].some((i) => weak.includes(i))) d[6] = 1;
  }
  expected = weaklyDocumented(decode(data));
});

test("no marks when everybody has a document", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator(".xc-nodoc, #nodocBtn, .xp-nodoc, .xc-weak, #weakBtn, .xp-weak, .weak-src")).toHaveCount(0);
  await expectNoErrors(errors);
});

test("marks people without a document in the tree, the legend, the profile and the search", async ({ page }) => {
  await withoutDocuments(page);
  const errors = await open(page);
  expect(expected).toEqual(BARE);
  await expect(page.locator("#xpNodes .xc-nodoc")).toHaveCount(BARE.length);

  const btn = page.locator("#nodocBtn");
  await expect(btn).toHaveText(`Sem documento${BARE.length}`);
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  const opacity = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).opacity);
  expect(await opacity("#xpNodes .xn.nodoc")).toBe("1");
  expect(await opacity("#xpNodes .xn:not(.nodoc):not(.sel)")).toBe("0.16");

  // Region click and language change rebuild the legend; the button and its state stay.
  await page.locator('.lang button[data-lang="en"]').click();
  await expect(btn).toHaveText(`No document${BARE.length}`);
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await btn.click();
  expect(await opacity("#xpNodes .xn:not(.nodoc):not(.sel)")).toBe("1");

  await page.evaluate((id) => (location.hash = "#p/" + id), BARE[0]);
  await expect(page.locator("#xpPanel .xp-nodoc")).toContainText("No document.");
  await page.evaluate(() => (location.hash = "#p/DEMO-A06"));
  await expect(page.locator("#xpPanel .xp-nodoc")).toHaveCount(0);

  const name = await page.evaluate((id) => JSON.parse(document.getElementById("data")!.textContent!).people.find((p: string[]) => p[0] === id)[1], BARE[0]);
  if (!(await page.locator("#xq").isVisible())) await page.locator(".xq-open").click();
  await page.locator("#xq").fill(name);
  await expect(page.locator("#xqList .xq-nodoc").first()).toBeVisible();
  await expectNoErrors(errors);
});

test("marks weak sources and the people who have nothing better", async ({ page }) => {
  await withWeakSources(page);
  const errors = await open(page);
  expect(expected).toEqual(expect.arrayContaining(WEAK));
  await expect(page.locator("#xpNodes .xc-weak")).toHaveCount(expected.length);

  const weak = page.locator("#weakBtn"), nodoc = page.locator("#nodocBtn");
  await expect(weak).toHaveText(`Só fonte fraca${expected.length}`);
  await nodoc.click();
  await weak.click(); // one highlight at a time
  await expect(nodoc).toHaveAttribute("aria-pressed", "false");
  await expect(weak).toHaveAttribute("aria-pressed", "true");
  const opacity = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).opacity);
  expect(await opacity("#xpNodes .xn.weak")).toBe("1");
  expect(await opacity("#xpNodes .xn:not(.weak):not(.sel)")).toBe("0.16");
  await weak.click();

  await page.evaluate((id) => (location.hash = "#p/" + id), WEAK[0]);
  await expect(page.locator("#xpPanel .xp-weak")).toContainText("Só fonte fraca.");
  await expect(page.locator("#xpPanel .weak-src").first()).toHaveText("Fonte fraca");
  await page.locator('.lang button[data-lang="en"]').click();
  await expect(page.locator("#xpPanel .xp-weak")).toContainText("Weak sources only.");
  await expect(page.locator("#xpPanel .weak-src").first()).toHaveText("Weak source");
  // Documents page: the sign is on the weak rows and on no other.
  const rows = await page.locator("#doclist li[data-weak]").count();
  expect(rows).toBeGreaterThan(0);
  await expect(page.locator("#doclist .weak-src")).toHaveCount(rows);
  await expectNoErrors(errors);
});
