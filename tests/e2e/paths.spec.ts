/** Everybody the root descends from has a card in the tree, also when the stored paths disagree with the parent links. */
import { expect, test } from "@playwright/test";
import type { RawData } from "../../src/lib/data.ts";
import { consistentPaths } from "../../src/lib/paths.ts";
import { dataBlock } from "../../src/worker/render.ts";
import { expectNoErrors, open } from "./helpers.ts";

test.use({ viewport: { width: 1440, height: 900 } });

for (const broken of [false, true])
  test(broken ? "a removed parent link hides nobody who has another line" : "every ancestor has a card", async ({ page }) => {
    let people = 0;
    await page.route("**/", async (route) => {
      const res = await route.fetch();
      const html = (await res.text()).replace(/(<script[^>]*id="data"[^>]*>)([\s\S]*?)(<\/script>)/, (_m, a, json, b) => {
        const data = JSON.parse(json) as RawData;
        if (broken) {
          const i = data.people.findIndex((p) => p[1] === "Inácio Arantes");
          data.people.find((p) => p[5] === i && p[10] + "F" === data.people[i][10])![5] = -1;
        }
        people = consistentPaths(data.people, data.root).size;
        // The Worker does this to the data in KV.
        return a + dataBlock(JSON.stringify(data)) + b;
      });
      await route.fulfill({ response: res, body: html });
    });
    const errors = await open(page);
    expect(people).toBeGreaterThan(30);
    await expect(page.locator("#xpNodes .xn")).toHaveCount(people);
    await expectNoErrors(errors);
  });
