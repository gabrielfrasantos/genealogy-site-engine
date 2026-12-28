import type { RawData } from "../lib/data.ts";
import { repairPaths } from "../lib/paths.ts";
import { buildSite, parsePalette, type SiteVars } from "./site.ts";

const SLOT = /\{\{slot:(\w+)\}\}/g;

/** The KV values, as stored: JSON text. `audit` is optional. */
export interface SiteContent {
  data: string;
  geo: string;
  bounds: string;
  site: string;
  audit?: string;
}

export type Compiled = (string | { slot: string })[];

export function compile(template: string): Compiled {
  const out: Compiled = [];
  let pos = 0;
  for (const m of template.matchAll(SLOT)) {
    out.push(template.slice(pos, m.index), { slot: m[1] });
    pos = m.index! + m[0].length;
  }
  out.push(template.slice(pos));
  return out;
}

export const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

/** JSON text placed inside <script type="application/json">: it must not be able to close the tag. */
export function jsonBlock(text: string): string {
  JSON.parse(text); // refuse anything that is not JSON
  return text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
}

/** The family data, with the stored paths corrected when the tree could not draw somebody (see src/lib/paths.ts). */
export function dataBlock(text: string): string {
  const data = JSON.parse(text) as Partial<RawData> | null;
  if (!Array.isArray(data?.people)) return jsonBlock(text);
  return jsonBlock(repairPaths({ people: data.people, root: data.root ?? 0 }) ? JSON.stringify(data) : text);
}

export function siteCss(palette: string[]): string {
  return ":root{" + palette.map((c, i) => `--r${i}:${c}`).join(";") + "}";
}

/** Fill every slot. Unknown slots are an error, so a template typo cannot ship silently. */
export function render(compiled: Compiled, content: SiteContent, vars: SiteVars, features: { scans?: boolean } = {}): string {
  const site = buildSite(JSON.parse(content.site), vars);
  // Only says that signed-in family can see scans; the scans themselves never reach this page.
  if (features.scans) site.scans = true;
  const values: Record<string, () => string> = {
    title: () => escapeText(vars.SITE_TITLE),
    description: () => escapeAttr(vars.SITE_DESCRIPTION),
    rootName: () => escapeText(vars.ROOT_NAME),
    rootFullName: () => escapeText(vars.ROOT_FULL_NAME),
    siteCss: () => siteCss(parsePalette(vars.PALETTE)),
    data: () => dataBlock(content.data),
    geo: () => jsonBlock(content.geo),
    bounds: () => jsonBlock(content.bounds),
    audit: () => jsonBlock(content.audit ?? "null"),
    site: () => JSON.stringify(site).replace(/</g, "\\u003c"),
  };
  return compiled
    .map((c) => {
      if (typeof c === "string") return c;
      const f = values[c.slot];
      if (!f) throw new Error(`unknown slot {{slot:${c.slot}}}`);
      return f();
    })
    .join("");
}
