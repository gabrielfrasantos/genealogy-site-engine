/**
 * Load a site into the LOCAL dev KV (.wrangler/state) and .dev.vars. Never touches Cloudflare.
 *
 *   node scripts/local-seed.ts fixtures/demo-family     # the fictional family (default)
 *   node scripts/local-seed.ts _source/genealogia/kv    # real data, for the parity check
 *
 * The folder holds data.json, geo.json, bounds.json, site.json and optionally vars.json
 * (without vars.json the fixture vars of wrangler.jsonc apply).
 */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "fixtures/demo-family";
const KEYS = ["data", "geo", "bounds", "site"];

for (const k of KEYS) {
  const file = join(dir, `${k}.json`);
  if (!existsSync(file)) throw new Error(`${file} is missing`);
  execFileSync(
    "npx",
    ["--no", "--", "wrangler", "kv", "key", "put", "--local", "--binding", "SITE_KV", k, "--path", file],
    { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, WRANGLER_HIDE_BANNER: "true", WRANGLER_LOG: "error" } },
  );
}

const varsFile = [join(dir, "vars.json"), join(dir, "..", "vars.json")].find(existsSync);
if (varsFile && !dir.startsWith("fixtures")) {
  const vars = JSON.parse(readFileSync(varsFile, "utf8")) as Record<string, string>;
  // dotenv does not unescape quotes: wrap each value in a quote character it does not contain.
  const quote = (v: string) => {
    const q = ["'", '"', "`"].find((c) => !v.includes(c));
    if (!q || v.includes("\n")) throw new Error(`cannot write this value to .dev.vars: ${v.slice(0, 30)}…`);
    return q + v + q;
  };
  writeFileSync(".dev.vars", Object.entries(vars).map(([k, v]) => `${k}=${quote(v)}`).join("\n") + "\n");
  console.log(`local KV <- ${dir}, .dev.vars <- ${varsFile}`);
} else {
  rmSync(".dev.vars", { force: true });
  console.log(`local KV <- ${dir}, vars from wrangler.jsonc`);
}
