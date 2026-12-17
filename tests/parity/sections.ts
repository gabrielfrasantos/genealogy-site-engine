import type { Page } from "@playwright/test";

/** Page sections, in page order. A site that lacks one simply skips it. */
export const SECTIONS = [
  { name: "tree-explorer", selector: "#explorer" },
  { name: "generations", selector: "#geracoes" },
  { name: "map", selector: "#atlas-section" },
  { name: "tree-wheel", selector: "#tree" },
  { name: "eras", selector: "#epocas" },
  { name: "documents", selector: "#documents" },
] as const;

export const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
} as const;

export const LANGS = ["pt", "en"] as const;

/** Load the page in one language and wait until it has settled. */
export async function openSite(page: Page, url: string, lang: (typeof LANGS)[number]) {
  await page.goto(url, { waitUntil: "networkidle" });
  if (lang === "en") {
    const en = page.locator('.lang button[data-lang="en"]');
    // The old Frahia mobile layout covers this button; a real tap fails there.
    await en.click({ timeout: 5_000 }).catch(() => en.dispatchEvent("click"));
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await settle(page);
}

/**
 * enslaved.js re-marks the page every 1.5 s (setInterval), so what is on screen depends on timing.
 * Wait one full cycle after anything that re-renders.
 */
export const SCAN_MS = 1_700;
export const settle = (page: Page) => page.waitForTimeout(SCAN_MS);
