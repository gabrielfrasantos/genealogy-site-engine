/** The page and the tested modules in src/lib agree on the fixture: same eras, search results, labels. */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { decode, type RawData } from "../../src/lib/data.ts";
import { lifeSpan } from "../../src/lib/dates.ts";
import { eraMembers } from "../../src/lib/eras.ts";
import { relationLabel, slotCounts } from "../../src/lib/generations.ts";
import { placeNamer } from "../../src/lib/places.ts";
import { buildIndex, searchDocs } from "../../src/lib/search.ts";
import { open } from "./helpers.ts";

const raw = JSON.parse(readFileSync("fixtures/demo-family/data.json", "utf8")) as RawData;
const site = JSON.parse(readFileSync("fixtures/demo-family/site.json", "utf8"));
const fam = decode(raw);
const toPt = placeNamer(site.placeNamesPt);

test.use({ viewport: { width: 1440, height: 900 } });

test("era members", async ({ page }) => {
  await open(page);
  const members = eraMembers(fam, site.eras);
  for (const era of site.eras) {
    await page.locator(`#eraStrip [data-era="${era.id}"]`).click();
    const ids = await page.locator("#eraBody .chip[data-id]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id));
    expect(ids, era.id).toEqual(members[era.id]);
  }
});

test("document search", async ({ page }) => {
  await open(page);
  const index = buildIndex(fam, {}, (s) => toPt(s, "pt"));
  for (const q of ["inventario", "arantes", "lisboa", "vila serena", "registro obito", "zzzz"]) {
    await page.locator("#q").fill(q);
    const hits = searchDocs(fam, index, { q });
    if (hits.length === 0) await expect(page.locator("#doclist .empty")).toBeVisible();
    else {
      const want = hits.length === fam.docs.length ? `todos os ${fam.docs.length}` : `${hits.length} de ${fam.docs.length}`;
      await expect(page.locator("#docStatus"), q).toContainText(want); // the input is debounced
      const titles = await page.locator("#doclist .doc .t").allInnerTexts();
      expect(titles, q).toEqual(hits.slice(0, 40).map((i) => fam.docs[i].t));
    }
  }
});

test("relation labels and life spans in the drawer", async ({ page }) => {
  await open(page);
  for (const lang of ["pt", "en"] as const) {
    await page.locator(`.lang button[data-lang="${lang}"]`).click();
    for (const name of ["Aurélio Ventura", "Inês Moreira", "Gaspar Quaresma", "Baltasar Ventura"]) {
      const p = Object.values(fam.people).find((x) => x.n === name)!;
      await page.locator("#q").fill(name.split(" ")[0]);
      await page.locator(`#doclist .chip[data-id="${p.id}"]`).first().click();
      await expect(page.locator("#drawer")).toHaveClass(/open/);
      await expect(page.locator("#dRel")).toHaveText(relationLabel(p, fam.root, lang, site.text[lang].rel));
      await expect(page.locator("#dBody")).toContainText(lifeSpan(p)!);
      await page.keyboard.press("Escape");
    }
  }
});

test("generation counts", async ({ page }) => {
  await open(page);
  const counts = slotCounts(fam);
  await expect(page.locator("#geracoes .gx-g")).toHaveCount(counts.length);
  for (const { gen, found, slots } of counts)
    await expect(page.locator(`#geracoes .gx-g[data-g="${gen}"] small`)).toHaveText(`${found}/${slots}`);
});
