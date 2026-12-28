import { expect, type Page } from "@playwright/test";

/** External libraries and fonts come from CDNs; their hiccups are not the page's errors. */
const EXTERNAL = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/;

/** Open the page, collect its errors, wait until it has settled. */
export async function open(page: Page, lang: "pt" | "en" = "pt") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !EXTERNAL.test(`${m.location().url} ${m.text()}`)) errors.push(m.text());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  if (lang === "en") await page.locator('.lang button[data-lang="en"]').click();
  await page.evaluate(() => document.fonts.ready);
  // enslaved.js re-marks the page every 1.5 s.
  await page.waitForTimeout(1_700);
  return errors;
}

export const text = (page: Page, sel: string) => page.locator(sel).first().innerText();

export async function expectNoErrors(errors: string[]) {
  expect(errors, errors.join("\n")).toEqual([]);
}
