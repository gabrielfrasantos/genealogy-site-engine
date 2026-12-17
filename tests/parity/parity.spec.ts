/**
 * Live parity: screenshots of every section, desktop + mobile, PT + EN.
 *
 * Real data, so snapshots go to baseline-live/ (git-ignored), never to git.
 *   1. Record the live site:  PARITY_SITE=genealogia PARITY_URL=https://gfdossantos.com/family/ npx playwright test --project=parity --update-snapshots
 *   2. Check a rebuild:       PARITY_SITE=genealogia PARITY_URL=http://localhost:8787/ npx playwright test --project=parity
 */
import { expect, test } from "@playwright/test";
import { LANGS, SECTIONS, VIEWPORTS, openSite, settle } from "./sections.ts";

const url = process.env.PARITY_URL;
const site = process.env.PARITY_SITE;

test.skip(!url || !site, "set PARITY_URL and PARITY_SITE");

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const lang of LANGS) {
    test.describe(`${vpName} ${lang}`, () => {
      test.use({ ...vp, reducedMotion: "reduce" });
      test(`sections`, async ({ page }) => {
        await openSite(page, url!, lang);
        for (const s of SECTIONS) {
          const loc = page.locator(s.selector);
          if ((await loc.count()) === 0 || !(await loc.isVisible())) continue;
          await loc.scrollIntoViewIfNeeded();
          await settle(page);
          await expect.soft(loc, `${s.name}`).toHaveScreenshot(`${site}/${vpName}-${lang}-${s.name}.png`, {
            animations: "disabled",
            caret: "hide",
            maxDiffPixelRatio: 0.002,
          });
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect.soft(page, "top").toHaveScreenshot(`${site}/${vpName}-${lang}-top.png`, {
          animations: "disabled",
          maxDiffPixelRatio: 0.002,
        });
      });
    });
  }
}
