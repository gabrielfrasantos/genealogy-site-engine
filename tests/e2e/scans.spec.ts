/** Document scans on the fixture: the tab, the viewer, the sign-in message. */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fitBoxes, fitPage, type Box } from "../../src/lib/scans.ts";
import { expectNoErrors, open } from "./helpers.ts";

const { scans } = JSON.parse(readFileSync("fixtures/demo-family/scans.json", "utf8"));
const select = (page: Page, id: string) => page.evaluate((i) => (location.hash = "#p/" + i), id);
const docs = (page: Page) => page.locator("#scnTabD");
const FATHER = "DEMO-A08", MOTHER = "DEMO-A09", DAUGHTER = "DEMO-A15";

/** The person's box must be on the visible part of the stage. */
async function expectBoxInView(page: Page) {
  await expect
    .poll(async () => {
      const s = (await page.locator(".scn-stage").boundingBox())!, b = await page.locator(".scn-sheet .box").first().boundingBox();
      return !!b && b.width > 20 && b.x >= s.x - 1 && b.y >= s.y - 1 && b.x + b.width <= s.x + s.width + 1 && b.y + b.height <= s.y + s.height + 1;
    })
    .toBe(true);
}

test("on a phone the source panel stays inside the screen and leaves room for the image", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page);
  await select(page, FATHER);
  await docs(page).click();
  await page.locator(".scn-list button").first().click();
  await page.locator(".scn-src summary").click();
  expect(await page.locator(".scn-dlg").evaluate((d) => d.scrollWidth <= d.clientWidth && d.scrollLeft === 0)).toBe(true);
  expect((await page.locator(".scn-stage").boundingBox())!.height).toBeGreaterThan(150);
  await page.locator(".scn-src summary").click();
  await expect(page.locator(".scn-foot")).toBeVisible();
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("lists a person's documents and zooms to their part, for each person in it", async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator(".scn-tabs")).toHaveCount(0); // the root is living
    await select(page, FATHER);
    await expect(page.locator("#xpPanel .xp-facts").first()).toBeVisible();
    await docs(page).click();
    for (const part of await page.locator("#xpPanel .xp-facts").all()) await expect(part).toBeHidden();
    await expect(page.locator(".scn-list li")).toHaveCount(2);
    await page.locator(".scn-list button").first().click();

    const dlg = page.locator(".scn-dlg");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator("h2")).toHaveText(scans[0].t);
    await expect.poll(() => dlg.locator(".scn-sheet img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
    await expectBoxInView(page);
    await expect(dlg.locator(".scn-status")).toBeEmpty();
    const y = (await dlg.locator(".box").boundingBox())!.y;

    await dlg.locator(`[data-pid="${MOTHER}"]`).click();
    await expect(dlg.locator(".box.draft")).toHaveCount(1);
    await expect(dlg.locator(".scn-status")).toContainText("ainda não conferida");
    await expectBoxInView(page);

    await dlg.locator(".mark").click();
    await expect(dlg.locator(".box")).toHaveCount(0);
    await dlg.locator(".mark").click();
    const w0 = (await dlg.locator(".box").boundingBox())!.width;
    await dlg.locator(".in").click();
    expect((await dlg.locator(".box").boundingBox())!.width).toBeGreaterThan(w0 * 1.3);
    await dlg.locator(".whole").click();
    expect((await dlg.locator(".scn-sheet").boundingBox())!.height).toBeLessThanOrEqual((await dlg.locator(".scn-stage").boundingBox())!.height);
    expect(y).toBeGreaterThan(0);

    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expectNoErrors(errors);
  });

  test("opens on the page where the person is, and turns pages", async ({ page }) => {
    await open(page, "en");
    await select(page, DAUGHTER);
    await docs(page).click();
    await page.locator(".scn-list button").click();
    const dlg = page.locator(".scn-dlg");
    await expect(dlg.locator(".scn-count")).toHaveText("Page 2 of 2");
    await expect(dlg.locator(".next")).toBeDisabled();
    await dlg.locator(".prev").click();
    await expect(dlg.locator(".scn-count")).toHaveText("Page 1 of 2");
    await expect(dlg.locator(".box")).toHaveCount(0);
    await dlg.locator(".person").click();
    await expect(dlg.locator(".scn-count")).toHaveText("Page 2 of 2");
    await dlg.locator(`[data-pid="${FATHER}"]`).click();
    await expect(dlg.locator(".scn-status")).toContainText("not marked yet");
  });

  test("says where to find each document, and what is missing", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await select(page, FATHER);
    await docs(page).click();
    const cards = page.locator(".scn-list li");
    await expect(cards.nth(0)).toContainText("Fonte: Arquivo Exemplo, livro 3, folha 12");
    await expect(cards.nth(1)).toContainText("Fonte a localizar");
    await cards.nth(0).locator("button").click();
    const src = page.locator(".scn-src");
    await expect(src.locator("dl")).toBeHidden();
    await src.locator("summary").click();
    await expect(src.locator("dl")).toContainText("Paróquia de Vila Serena, batismos");
    await expect(src.getByRole("link", { name: "https://example.org/demo/livro" })).toHaveAttribute("rel", "noopener");
    await expect(src.getByRole("link", { name: "Página 1 de 1" })).toHaveAttribute("href", "https://example.org/demo/original");
    await src.locator(".copy").click();
    await expect(src.locator(".scn-said")).toHaveText("Citação copiada.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Arquivo Exemplo. Paróquia de Vila Serena, batismos. livro 3, folha 12. https://example.org/demo/livro");
    await page.keyboard.press("Escape");
    await cards.nth(1).locator("button").click();
    await src.locator("summary").click();
    await expect(src.locator("dl")).toContainText("O arquivo e o número do inventário.");
  });

  test("keeps the tab across people and languages, and says when there is nothing", async ({ page }) => {
    await open(page);
    await select(page, FATHER);
    await docs(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(docs(page)).toHaveAttribute("aria-selected", "true");
    await select(page, "DEMO-A12");
    await expect(page.locator(".scn-note")).toContainText("Ainda não há imagens");
    await page.locator('.lang button[data-lang="en"]').click();
    await expect(page.locator(".scn-note")).toContainText("No document images");
    await expect(page.locator(".scn-tabs")).toHaveCount(1);
  });

  // Signed out, the Worker answers 401; Cloudflare Access, in front of it, redirects to its login page.
  for (const [who, status, headers] of [["Worker", 401, {}], ["Access", 302, { location: "https://ventura.cloudflareaccess.com/cdn-cgi/access/login" }]] as const)
    test(`offers the sign-in when the ${who} refuses`, async ({ page }) => {
      await page.route("**/private/scans.json", (r) => r.fulfill({ status, headers }));
      await open(page);
      await select(page, FATHER);
      await docs(page).click();
      await expect(page.locator(".scn-note")).toContainText("só para a família");
      await expect(page.locator(".scn-list")).toHaveCount(0);
      await page.unroute("**/private/scans.json");
      await page.locator(".scn-note a").click(); // the local Worker signs everyone in and sends them back
      await expect(page).toHaveURL(new RegExp(`/#p/${FATHER}$`));
      await expect(page.locator(".scn-list li")).toHaveCount(2);
    });

  test("offers a retry after an error", async ({ page }) => {
    await page.route("**/private/scans.json", (r) => r.fulfill({ status: 500 }));
    await open(page);
    await select(page, FATHER);
    await docs(page).click();
    await expect(page.locator(".scn-note")).toContainText("Não foi possível");
    await page.unroute("**/private/scans.json");
    await page.locator(".scn-note button").click();
    await expect(page.locator(".scn-list li")).toHaveCount(2);
  });

  test("computes the same zoom as src/lib/scans.ts", async ({ page }) => {
    await open(page);
    const stage = { w: 900, h: 600 }, sheet = { w: 1200, h: 1600 };
    const cases: Box[][] = [[], [[0.1, 0.2, 0.8, 0.1]], [[0.1, 0.1, 0.1, 0.1], [0.5, 0.8, 0.2, 0.1]], [[0.5, 0.5, 0.001, 0.001]]];
    for (const boxes of cases)
      expect(await page.evaluate(([s, p, b]) => (window as any).__scn.fitBoxes(s, p, b), [stage, sheet, boxes] as const)).toEqual(fitBoxes(stage, sheet, boxes));
    expect(await page.evaluate(([s, p]) => (window as any).__scn.fitPage(s, p), [stage, sheet] as const)).toEqual(fitPage(stage, sheet));
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("the viewer fits the screen and closes by touch", async ({ page }) => {
    const errors = await open(page);
    await select(page, FATHER);
    await docs(page).tap();
    await page.locator(".scn-list button").first().tap();
    await expectBoxInView(page);
    const d = await page.locator(".scn-dlg").evaluate((e) => [e.scrollWidth, e.clientWidth]);
    expect(d[0]).toBeLessThanOrEqual(d[1]);
    await page.locator(".scn-dlg .close").tap();
    await expect(page.locator(".scn-dlg")).toHaveCount(0);
    await expectNoErrors(errors);
  });
});
