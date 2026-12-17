/**
 * Visual regression on the fictional fixture family. Snapshots are committed (no real data).
 * Committed snapshots come from the CI container (run CI by hand with update_snapshots to refresh them).
 * Locally: npm run test:visual:baseline before a change, npm run test:visual after it.
 */
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { LANGS, SECTIONS, VIEWPORTS, settle } from "../parity/sections.ts";
import { open } from "./helpers.ts";

const committed = process.env.VISUAL_SNAPSHOTS === "committed";

for (const [vpName, vp] of Object.entries(VIEWPORTS))
  test.describe(vpName, () => {
    test.use({ ...vp });
    for (const lang of LANGS)
      test(lang, async ({ page }) => {
        const updating = ["all", "changed"].includes(test.info().config.updateSnapshots);
        test.skip(!committed && !updating && !existsSync(".visual-local"), "no local visual baseline: run npm run test:visual:baseline first");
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
