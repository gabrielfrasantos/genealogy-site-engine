/**
 * Load a site into the LOCAL dev KV (.wrangler/state) and .dev.vars. Never touches Cloudflare.
 *
 *   node scripts/local-seed.ts fixtures/demo-family     # the fictional family (default)
 *   node scripts/local-seed.ts _source/genealogia/kv    # real data, for the parity check
 *
 * The folder holds data.json, geo.json, bounds.json, site.json and optionally audit.json and vars.json
 * and optionally scans.json with the document images in scans/, which go to the local R2 bucket
 * (without vars.json the fixture vars of wrangler.jsonc apply; without audit.json the local key is removed).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { getPlatformProxy } from "wrangler";
import { SCAN_FILE } from "../src/lib/scans.ts";
import { fixtureVars } from "./lib/wrangler-config.ts";
import { join } from "node:path";

const dir = process.argv[2] ?? "fixtures/demo-family";
const KEYS = ["data", "geo", "bounds", "site"];
const OPTIONAL_KEYS = ["audit", "scans"];
const wrangler = (args: string[]) =>
  execFileSync("npx", ["--no", "--", "wrangler", "kv", "key", ...args, "--local", "--binding", "SITE_KV"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true", WRANGLER_LOG: "error" },
  });

for (const k of [...KEYS, ...OPTIONAL_KEYS]) {
  const file = join(dir, `${k}.json`);
  if (existsSync(file)) wrangler(["put", k, "--path", file]);
  else if (OPTIONAL_KEYS.includes(k)) wrangler(["delete", k]); // never leave another site's audit behind
  else throw new Error(`${file} is missing`);
}

const scanDir = join(dir, "scans");
const images = existsSync(scanDir) ? readdirSync(scanDir).filter((f) => SCAN_FILE.test(f)) : [];
if (images.length) {
  const { env, dispose } = await getPlatformProxy<{ SCANS: R2Bucket }>();
  for (const f of images) await env.SCANS.put(f, readFileSync(join(scanDir, f)));
  await dispose();
}

// Always write .dev.vars, even for the fixture: the dev server only reloads vars when the file changes,
// and a deleted file can leave the previous site's names on screen.
const varsFile = [join(dir, "vars.json"), join(dir, "..", "vars.json")].find(existsSync);
const useFile = varsFile && !dir.startsWith("fixtures");
const vars: Record<string, string> = useFile ? JSON.parse(readFileSync(varsFile!, "utf8")) : fixtureVars();
// dotenv does not unescape quotes: wrap each value in a quote character it does not contain.
const quote = (v: string) => {
  const q = ["'", '"', "`"].find((c) => !v.includes(c));
  if (!q || v.includes("\n")) throw new Error(`cannot write this value to .dev.vars: ${v.slice(0, 30)}…`);
  return q + v + q;
};
// Document scans: no Cloudflare Access on localhost, so the local Worker serves them without a sign-in.
vars.SCANS_OPEN_LOCAL = "1";
writeFileSync(".dev.vars", Object.entries(vars).map(([k, v]) => `${k}=${quote(v)}`).join("\n") + "\n");
console.log(`local KV <- ${dir}${images.length ? `, ${images.length} scan image(s)` : ""}, .dev.vars <- ${useFile ? varsFile : "wrangler.jsonc (fixture)"}`);
