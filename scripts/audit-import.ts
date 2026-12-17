/**
 * Turn a family-search-audit export into a site's optional `audit` KV value.
 *
 *   python -m fsaudit <ROOT-ID> --tree --export-site /tmp/audit-export.json     (in family-search-audit)
 *   node scripts/audit-import.ts /tmp/audit-export.json _sites/genealogia     # writes _sites/genealogia/audit.json
 *   npm run site:upload -- genealogia-preview                                  # dry run; shows the new key
 *
 * Keeps only people who are on the site, at most MAX_PROBLEMS problems and MAX_LEADS leads each (the page is
 * one HTML document: every byte here is sent to every visitor), and drops the long lead explanations.
 * The output is validated with the site's data. Prints counts and sizes only, never names.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AuditSchema, type AuditJson } from "../src/schema/schemas.ts";
import { hasErrors, validateSite } from "../src/schema/validate.ts";
import { loadSiteDir } from "./validate.ts";

export const MAX_PROBLEMS = 4;
export const MAX_LEADS = 3;

export function trimAudit(raw: unknown, siteIds: Set<string>): { audit: AuditJson; kept: number; dropped: number } {
  const full = AuditSchema.parse(raw);
  const people: AuditJson["people"] = {};
  let dropped = 0;
  for (const [id, p] of Object.entries(full.people)) {
    if (!siteIds.has(id)) {
      dropped++;
      continue;
    }
    people[id] = {
      ...p,
      problems: p.problems.slice(0, MAX_PROBLEMS),
      leads: p.leads.slice(0, MAX_LEADS).map(({ title, priority, url }) => ({ title, priority, url })),
    };
  }
  return { audit: { ...full, people }, kept: Object.keys(people).length, dropped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [src, dir] = process.argv.slice(2);
  if (!src || !dir) throw new Error("usage: node scripts/audit-import.ts <fsaudit-export.json> <site dir>");
  const data = JSON.parse(readFileSync(join(dir, "data.json"), "utf8")) as { people: unknown[][] };
  const ids = new Set(data.people.map((p) => String(p[0])));
  const { audit, kept, dropped } = trimAudit(JSON.parse(readFileSync(src, "utf8")), ids);
  const text = JSON.stringify(audit);
  const issues = validateSite({ ...loadSiteDir(dir), audit: text }).filter((i) => i.where.startsWith("audit"));
  for (const i of issues) console.log(`${i.level === "error" ? "ERROR" : "warn "}  ${i.where}: ${i.message}`);
  if (hasErrors(issues)) process.exit(1);
  writeFileSync(join(dir, "audit.json"), text);
  const scores = Object.values(audit.people).map((p) => p.score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  console.log(
    `${join(dir, "audit.json")}: ${kept} people (${dropped} audited people not on the site), ` +
      `${(Buffer.byteLength(text) / 1024).toFixed(1)} KB, average score ${avg.toFixed(1)}/10, audit of ${audit.created}`,
  );
}
