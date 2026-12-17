import { expect, test, type Page } from "@playwright/test";
import { expectNoErrors, open } from "./helpers.ts";

/**
 * The optional `audit` KV key (family-search-audit scores). The fixture has none, so the committed visual
 * snapshots show the page without it; here an invented audit is put into the served page.
 */
const AUDIT = {
  version: 1, tool: "fsaudit 0.3.0", created: "2026-12-17T10:00:00", mode: "tree", root: "DEMO-A00",
  people: {
    "DEMO-A04": {
      score: 9.5, label: "Proven", document: 4, consistency: 4, link: 1.5, line: 0.9025, generation: 3,
      parentsNamed: ["DEMO-A08"], partial: false,
      problems: [{ severity: "warning", code: "x", message: 'Index quirk <img src=x onerror="window.__xss=1">' }],
      leads: [
        { title: "Prove the mother of Otávio Ventura", priority: 1, url: "https://www.familysearch.org/search/record/results?q=1" },
        { title: "Unsafe link", priority: 2, url: "javascript:window.__xss=2" },
      ],
    },
    "DEMO-A05": { score: 2.5, label: "Weak", document: 1, consistency: 1, link: 0.5, generation: 3,
                  parentsNamed: [], partial: true, problems: [], leads: [] },
  },
};

async function withAudit(page: Page) {
  await page.route("**/", async (route) => {
    const res = await route.fetch();
    const html = (await res.text()).replace(
      /(<script type="application\/json" id="audit">)null(<\/script>)/,
      (_m, a, b) => a + JSON.stringify(AUDIT).replace(/</g, "\\u003c") + b,
    );
    await route.fulfill({ response: res, body: html });
  });
}

async function generation3(page: Page) {
  await page.locator('#geracoes .gx-g[data-g="3"]').click();
  return page.locator('#geracoes .gx-card[data-id="DEMO-A04"]');
}

test.describe("FamilySearch audit", () => {
  test("without an audit the page shows no audit scores", async ({ page }) => {
    const errors = await open(page);
    await expect(await generation3(page)).not.toContainText("/10");
    await expect(page.locator("#gxSum")).not.toContainText("/10");
    await expectNoErrors(errors);
  });

  test("shows each audited person's score on the cards, the table and the summary", async ({ page }) => {
    await withAudit(page);
    const errors = await open(page);
    const card = await generation3(page);
    await expect(card).toContainText("9,5/10");
    await expect(page.locator('#geracoes .gx-card[data-id="DEMO-A06"]')).not.toContainText("/10");
    await expect(page.locator("#gxSum")).toContainText("nota média da auditoria 6/10");
    await page.locator('#gxView button[data-v="table"]').click();
    await expect(page.locator("#gxBody thead")).toContainText("Auditoria");
    await expect(page.locator('#gxBody tr[data-id="DEMO-A04"]')).toContainText("9,5/10 · Comprovada");
    await page.locator('#gxView button[data-v="grid"]').click();
    await page.locator('.lang button[data-lang="en"]').click();
    await expect(card).toContainText("9.5/10 audit");
    await expectNoErrors(errors);
  });

  test("the profile shows the audit, escapes its text and links only to https", async ({ page }) => {
    await withAudit(page);
    const errors = await open(page);
    await (await generation3(page)).click();
    const aud = page.locator("#dBody .gx-aud");
    await expect(aud).toContainText("Auditoria do FamilySearch");
    await expect(aud).toContainText("Documentos 4/4 · Coerência 4/4 · Elo com os pais 1,5/2");
    await expect(aud).toContainText("90%");
    await expect(aud).toContainText("Index quirk <img");
    await expect(aud.locator("img")).toHaveCount(0);
    await expect(aud.locator("a")).toHaveCount(1);
    await expect(aud.locator("a")).toHaveAttribute("href", /^https:\/\/www\.familysearch\.org\//);
    await expect(aud).toContainText("Unsafe link");
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expectNoErrors(errors);
  });

  test("a relative's partial score says so", async ({ page }) => {
    await withAudit(page);
    const errors = await open(page);
    await generation3(page);
    await page.locator('#geracoes .gx-card[data-id="DEMO-A05"]').click();
    await expect(page.locator("#dBody .gx-aud")).toContainText("Nota parcial");
    await expectNoErrors(errors);
  });
});
