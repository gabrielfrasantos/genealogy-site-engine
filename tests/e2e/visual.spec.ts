/**
 * Visual regression on the fictional fixture family. Snapshots are committed (no real data).
 * After an intended visual change: npm run test:visual:update, then look at every changed image.
 */
import { expect, test } from "@playwright/test";
import { LANGS, SECTIONS, VIEWPORTS, settle } from "../parity/sections.ts";
import { open } from "./helpers.ts";

for (const [vpName, vp] of Object.entries(VIEWPORTS))
  test.describe(vpName, () => {
    test.use({ ...vp });
    for (const lang of LANGS)
      test(lang, async ({ page }) => {
        await open(page, lang);
        await expect.soft(page).toHaveScreenshot(`${vpName}-${lang}-top.png`, { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.01 });
        for (const s of SECTIONS) {
          const loc = page.locator(s.selector);
          if ((await loc.count()) === 0 || !(await loc.isVisible())) continue;
          await loc.scrollIntoViewIfNeeded();
          await settle(page);
          await expect.soft(loc, s.name).toHaveScreenshot(`${vpName}-${lang}-${s.name}.png`, {
            animations: "disabled",
            caret: "hide",
            maxDiffPixelRatio: 0.01,
          });
        }
      });
  });
