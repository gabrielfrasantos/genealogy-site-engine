/**
 * Live parity, behaviour: the text the page shows after common interactions must match the live site.
 * Same workflow as parity.spec.ts (record against live with --update-snapshots, then check a rebuild).
 */
import { expect, test, type Page } from "@playwright/test";
import { LANGS, openSite, settle } from "./sections.ts";

const url = process.env.PARITY_URL;
const site = process.env.PARITY_SITE;
test.skip(!url || !site, "set PARITY_URL and PARITY_SITE");
test.use({ viewport: { width: 1440, height: 900 } });

const text = (page: Page, sel: string) =>
  page.locator(sel).evaluate((el) => (el as HTMLElement).innerText.replace(/\s+\n/g, "\n").trim());

for (const lang of LANGS) {
  test(`whole page text, ${lang}`, async ({ page }) => {
    await openSite(page, url!, lang);
    expect(await text(page, "body")).toMatchSnapshot(`${site}/text-${lang}-page.txt`);
    expect(await page.title()).toMatchSnapshot(`${site}/text-${lang}-title.txt`);
  });

  test(`every era, ${lang}`, async ({ page }) => {
    await openSite(page, url!, lang);
    const eras = page.locator("#eraStrip [data-era]");
    const n = await eras.count();
    expect(n).toBeGreaterThan(0);
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      await eras.nth(i).click();
      await settle(page);
      out.push(await text(page, "#eraBody"));
    }
    expect(out.join("\n=====\n")).toMatchSnapshot(`${site}/text-${lang}-eras.txt`);
  });

  test(`document search and person drawer, ${lang}`, async ({ page }) => {
    await openSite(page, url!, lang);
    await page.locator("#q").fill("a");
    await settle(page);
    const status = await text(page, "#docStatus");
    const firstDocs = await text(page, "#doclist");
    // Open the first person chip found in the documents list.
    const chip = page.locator("#doclist .chip").first();
    let drawer = "";
    if (await chip.count()) {
      await chip.click();
      await page.locator("#drawer.open, .drawer.open").first().waitFor();
      await settle(page);
      drawer = await text(page, "#dBody");
    }
    expect([status, firstDocs.slice(0, 4000), drawer].join("\n=====\n")).toMatchSnapshot(`${site}/text-${lang}-search.txt`);
  });

  test(`map time range, ${lang}`, async ({ page }) => {
    await openSite(page, url!, lang);
    const counts: string[] = [];
    for (const layer of await page.locator("#layers [role=radio], #layers button").all()) {
      await layer.click();
      await page.waitForTimeout(150);
      counts.push(await text(page, "#count"));
      counts.push(await text(page, "#topPlaces"));
    }
    expect(counts.join("\n=====\n")).toMatchSnapshot(`${site}/text-${lang}-map.txt`);
  });
}
