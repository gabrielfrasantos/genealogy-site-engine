/**
 * Validate one site's content folder: data.json, geo.json, bounds.json, site.json, and vars.json
 * (in the folder or its parent; the fixture folder uses the vars in wrangler.jsonc).
 *
 *   node scripts/validate.ts fixtures/demo-family
 *   node scripts/validate.ts _source/genealogia/kv [--quiet]
 *
 * Exit code 1 when there is any error. Warnings are listed but do not fail.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hasErrors, validateSite } from "../src/schema/validate.ts";
import { fixtureVars } from "./lib/wrangler-config.ts";

export function loadSiteDir(dir: string) {
  const read = (k: string) => readFileSync(join(dir, `${k}.json`), "utf8");
  const varsFile = [join(dir, "vars.json"), join(dir, "..", "vars.json")].find(existsSync);
  const vars = varsFile && !dir.startsWith("fixtures") ? (JSON.parse(readFileSync(varsFile, "utf8")) as Record<string, string>) : fixtureVars();
  const audit = existsSync(join(dir, "audit.json")) ? read("audit") : undefined;
  const scans = existsSync(join(dir, "scans.json")) ? read("scans") : undefined;
  return { data: read("data"), geo: read("geo"), bounds: read("bounds"), site: read("site"), vars, audit, scans };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] ?? "fixtures/demo-family";
  const issues = validateSite(loadSiteDir(dir));
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  if (!process.argv.includes("--quiet")) for (const i of issues) console.log(`${i.level === "error" ? "ERROR" : "warn "}  ${i.where}: ${i.message}`);
  console.log(`${dir}: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(hasErrors(issues) ? 1 : 0);
}
