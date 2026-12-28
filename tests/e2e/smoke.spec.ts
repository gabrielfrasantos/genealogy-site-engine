/** The page works on the fictional fixture family: every section, both languages, the main interactions. */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expectNoErrors, open, text } from "./helpers.ts";

const fixtureSite = JSON.parse(readFileSync("fixtures/demo-family/site.json", "utf8"));
const fixtureData = JSON.parse(readFileSync("fixtures/demo-family/data.json", "utf8"));

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("loads without errors, with every section", async ({ page }) => {
    const errors = await open(page);
    await expect(page).toHaveTitle("Genealogia da família Ventura");
    for (const id of ["explorer", "geracoes", "atlas-section", "epocas", "documents"]) await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator("#lede")).toContainText("Clara Ventura");
    await expect(page.locator("#atlas .leaflet-pane")).not.toHaveCount(0);
    await expectNoErrors(errors);
  });

  // The heat layer used to come from jsDelivr: when that failed, app.js stopped and took the map,
  // the document search and the profile drawer with it.
  test("works when jsDelivr is unreachable", async ({ page }) => {
    await page.route("https://cdn.jsdelivr.net/**", (r) => r.abort());
    const errors = await open(page);
    await expect(page.locator("#atlas .leaflet-heatmap-layer")).toHaveCount(1);
    await page.locator("#q").fill("inventario");
    await page.locator("#doclist .chip").first().click();
    await expect(page.locator("#dBody")).toContainText("Inácio Arantes");
    await expectNoErrors(errors);
  });

  test("asks again for the country outlines when the first try fails", async ({ page }) => {
    let asked = 0;
    await page.route("https://cdn.jsdelivr.net/npm/world-atlas@**", (r) => (asked++ ? r.continue() : r.abort()));
    await open(page);
    await expect.poll(() => asked).toBe(2);
  });

  test("the side panel shows parents and children, and goes to them", async ({ page }) => {
    const errors = await open(page);
    const of = (name: string) => fixtureData.people.findIndex((p: unknown[]) => p[1] === name);
    await page.locator(`#explorer .xn[data-i="${of("Rafael Ventura")}"]`).click();
    const family = page.locator("#xpPanel .xp-fam");
    await expect(family).toContainText("Pais");
    await expect(family.locator(".xp-kin")).toHaveText(["Otávio Ventura", "Benedita Lourenço", "Clara Ventura"]);
    await family.locator(".xp-kin", { hasText: "Benedita" }).click();
    await expect(page.locator("#xpPName")).toHaveText("Benedita Lourenço");
    await expect(page.locator("#xpPName")).toBeFocused();
    await expect(family).toContainText("Filho");
    await expect(family.locator(".xp-kin", { hasText: "Rafael" })).toHaveCount(1);
    // Someone whose parents are not known has only a child.
    await page.locator(`#explorer .xn[data-i="${of("Augusta Pires")}"]`).click();
    await expect(family).not.toContainText("Pais");
    await page.locator('.lang button[data-lang="en"]').click();
    await expect(family).toContainText(/Son|Daughter/);
    await expectNoErrors(errors);
  });

  test("switches between Portuguese and English", async ({ page }) => {
    await open(page);
    await expect(page.locator("#docH")).toHaveText("Documentos");
    await page.locator('.lang button[data-lang="en"]').click();
    await expect(page.locator("#docH")).toHaveText("Documents");
    await expect(page).toHaveTitle("Ventura family genealogy");
    await expect(page.locator("html")).toHaveAttribute("lang", /^en/);
    await page.locator('.lang button[data-lang="pt"]').click();
    await expect(page.locator("#docH")).toHaveText("Documentos");
  });

  test("searches and filters documents", async ({ page }) => {
    await open(page);
    const all = await text(page, "#docStatus");
    await page.locator("#q").fill("inventario");
    await expect(page.locator("#doclist .doc")).toHaveCount(1);
    await expect(page.locator("#doclist")).toContainText("Inventário de Inácio Arantes, 1931");
    await page.locator("#q").fill("zzzz");
    await expect(page.locator("#doclist .empty")).toBeVisible();
    await page.locator("#q").fill("");
    await expect(page.locator("#docStatus")).toHaveText(all);
    await page.locator('#kinds button[data-k="probate"]').click();
    for (const k of await page.locator("#doclist .doc .k").allInnerTexts()) expect(k).toBe("Inventários e testamentos");
  });

  test("opens a person from a document, and closes with Escape", async ({ page }) => {
    await open(page);
    await page.locator("#q").fill("inventario");
    await page.locator("#doclist .chip").first().click();
    const drawer = page.locator("#drawer");
    await expect(drawer).toHaveClass(/open/);
    await expect(page.locator("#dBody")).toContainText("Inácio Arantes");
    await page.keyboard.press("Escape");
    await expect(drawer).not.toHaveClass(/open/);
  });

  test("shows each era", async ({ page }) => {
    await open(page);
    const bars = page.locator("#eraStrip [data-era]");
    await expect(bars).toHaveCount(4);
    await expect(page.locator('#eraStrip [data-era="minas"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('#eraStrip [data-era="ilhas"]').click();
    await expect(page.locator("#eraBody h3").first()).toHaveText("Açores e Madeira");
    await expect(page.locator("#eraBody")).toContainText("um trecho fictício sobre as ilhas");
    await page.locator('#eraStrip [data-era="oeste"]').click();
    await expect(page.locator("#eraBody")).toContainText("sem pesquisa");
  });

  test("changes the map layer", async ({ page }) => {
    await open(page);
    const layers = page.locator("#layers [role=radio], #layers button");
    const seen = new Set<string>();
    for (const l of await layers.all()) {
      await l.click();
      seen.add(await text(page, "#count"));
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  test("marks notable people and people who enslaved others", async ({ page }) => {
    await open(page);
    await expect(page.locator("#explorer .xc-star")).not.toHaveCount(0);
    await page.locator('#eraStrip [data-era="minas"]').click();
    await page.waitForTimeout(1_700);
    await expect(page.locator("text=⛓").first()).toBeVisible();
  });

  test("a person without a FamilySearch page (LOCAL- id) has no link to it, but keeps the rest", async ({ page }) => {
    await page.route("**/", async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replaceAll("DEMO-A30", "LOCAL-A30") });
    });
    const errors = await open(page);
    const link = 'a[href*="/tree/person/details/"]';
    await page.evaluate(() => (location.hash = "#p/DEMO-A29"));
    await expect(page.locator(`#xpPanel ${link}`)).toHaveCount(1);
    await page.evaluate(() => (location.hash = "#p/LOCAL-A30"));
    await expect(page.locator("#xpPanel")).toContainText("Joaquim Arantes");
    await expect(page.locator(`#xpPanel ${link}`)).toHaveCount(0);

    await page.evaluate(() => {
      const b = document.createElement("button");
      b.className = "chip";
      b.dataset.id = "LOCAL-A30";
      document.querySelector("#doclist")!.append(b);
      b.click();
    });
    await expect(page.locator("#dBody")).toContainText("Joaquim Arantes");
    await expect(page.locator(`#dBody ${link}`)).toHaveCount(0);
    await expect(page.locator('#dBody [data-gx-tree="LOCAL-A30"]')).toHaveCount(1);
    await expect(page.locator("#dBody .slvbar")).toHaveCount(1);
    await expectNoErrors(errors);
  });

  test("lists municipal boundaries in the map legend only when the site has them", async ({ page }) => {
    await open(page);
    await expect(page.locator("#legend .hl.mun")).toHaveCount(1);

    // The same page with an empty municipal layer, as on a site whose bounds carry only states.
    await page.route("**/", async (route) => {
      const res = await route.fetch();
      const html = (await res.text()).replace(/(<script type="application\/json" id="bounds">)(.*?)(<\/script>)/s, (_m, a, json, b) => {
        const bounds = JSON.parse(json);
        bounds.m = Object.fromEntries(Object.keys(bounds.m).map((y) => [y, ""]));
        return a + JSON.stringify(bounds) + b;
      });
      await route.fulfill({ response: res, body: html });
    });
    const errors = await open(page);
    await expect(page.locator("#legend .histkey")).toBeVisible();
    await expect(page.locator("#legend .hl.mun")).toHaveCount(0);
    await expectNoErrors(errors);
  });

  test("badges people who held others in bondage, on the tree, in search and in the profile", async ({ page }) => {
    const errors = await open(page);
    const ids = Object.keys(fixtureSite.slv);
    const indexOf = (id: string) => fixtureData.people.findIndex((p: unknown[]) => p[0] === id);
    const enslaver = ids.find((id) => (fixtureSite.slv[id][3] ?? "enslaved") === "enslaved")!;
    const indigenous = ids.find((id) => fixtureSite.slv[id][3] === "indigenous")!;

    await expect(page.locator("#explorer .xc-slv")).toHaveCount(ids.length);
    await expect(page.locator(`#explorer .xn[data-i="${indexOf(indigenous)}"] .xc-slv`)).toHaveAttribute("data-kind", "indigenous");

    await page.locator(`#explorer .xn[data-i="${indexOf(enslaver)}"]`).click();
    await expect(page.locator("#xpPanel .xp-slv")).toContainText("Manteve pessoas escravizadas");
    await page.locator(`#explorer .xn[data-i="${indexOf(indigenous)}"]`).click();
    await expect(page.locator("#xpPanel .xp-slv")).toContainText("Manteve indígenas cativos ou administrados");
    await expect(page.locator("#xpPanel .xp-slv")).toContainText(fixtureSite.slv[indigenous][1]);
    await page.locator('.lang button[data-lang="en"]').click();
    await expect(page.locator("#xpPanel .xp-slv")).toContainText("Held Indigenous people");
    await page.locator(`#explorer .xn[data-i="${indexOf(fixtureData.people[0][0])}"]`).click();
    await expect(page.locator("#xpPanel .xp-slv")).toHaveCount(0);

    const name = fixtureData.people[indexOf(enslaver)][1] as string;
    await page.keyboard.press("Control+k");
    await page.keyboard.type(name.split(" ")[0]);
    await expect(page.locator(`#xsearch li[data-i="${indexOf(enslaver)}"] .slv`)).toHaveCount(1);
    await expectNoErrors(errors);
  });

  test("shows portraits in the tree nodes and the profile panel", async ({ page }) => {
    const errors = await open(page);
    const ids = Object.keys(fixtureData.photos);
    const indexOf = (id: string) => fixtureData.people.findIndex((p: unknown[]) => p[0] === id);
    await expect(page.locator("#explorer .xc-ph")).toHaveCount(ids.length);
    await expect(page.locator(`#explorer .xn[data-i="${indexOf(ids[0])}"] .xc-ph`)).toHaveAttribute("href", fixtureData.photos[ids[0]]);
    await page.locator(`#explorer .xn[data-i="${indexOf(ids[0])}"]`).click();
    await expect(page.locator("#xpPanel .xp-portrait img")).toHaveAttribute("src", fixtureData.photos[ids[0]]);
    await page.locator(`#explorer .xn[data-i="${indexOf(fixtureData.people[0][0])}"]`).click();
    await expect(page.locator("#xpPanel .xp-portrait img")).toHaveCount(0);
    await expect(page.locator("#xpPanel .xp-portrait svg")).toHaveCount(1);
    await expectNoErrors(errors);
  });

  test("shows generation counts", async ({ page }) => {
    await open(page);
    await expect(page.locator("#geracoes")).toContainText("G4");
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the language buttons can be tapped", async ({ page }) => {
    const errors = await open(page);
    await page.locator('.lang button[data-lang="en"]').tap();
    await expect(page.locator("#docH")).toHaveText("Documents");
    await expectNoErrors(errors);
  });
});
