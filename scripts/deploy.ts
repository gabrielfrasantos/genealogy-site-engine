/**
 * Build and deploy the engine (code only: the family data is already in KV) to one env.
 *
 *   node scripts/deploy.ts genealogia-preview              # build + wrangler deploy --dry-run
 *   node scripts/deploy.ts genealogia-preview --apply      # deploy the preview
 *   node scripts/deploy.ts genealogia --apply --production # production: only with the owner's go-ahead
 *
 * Before a real deploy it checks that the env's KV namespace exists and holds every key, and (for an
 * existing Worker) that every var is set, so the deploy cannot leave the site on the 503 page.
 * A preview's first deploy skips the var check: set vars right after (node scripts/site.ts vars <env> --apply).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { VAR_NAMES } from "../src/worker/site.ts";
import { accountId, cfJson } from "./lib/cf-api.ts";
import { siteEnvs } from "./lib/wrangler-config.ts";
import { KV_KEYS } from "./site.ts";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const envName = args.find((a) => !a.startsWith("--"));
const envs = siteEnvs();
if (!envName || !envs[envName]) {
  console.error(`usage: node scripts/deploy.ts <env> [--apply] [--production]. Envs: ${Object.keys(envs).join(", ")}`);
  process.exit(2);
}
const env = envs[envName];
const apply = flags.has("--apply");

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!env.preview && apply && !flags.has("--production"))
  fail(`${envName} is PRODUCTION (${env.worker}). Deploy a preview first; with the owner's go-ahead add --production.`);
if (env.kv.startsWith("TODO") && apply) fail(`${envName} has no KV namespace: node scripts/site.ts kv-create ${envName} --apply`);

async function preflight() {
  const account = await accountId();
  const keys = new Set(
    (await cfJson<{ name: string }[]>(`/accounts/${account}/storage/kv/namespaces/${env.kv}/keys?limit=100`)).map((k) => k.name),
  );
  const missing = KV_KEYS.filter((k) => !keys.has(k));
  if (missing.length) fail(`KV of ${envName} lacks ${missing.join(", ")}: node scripts/site.ts upload ${envName} --apply`);
  // Listed is not yet readable: a "not found" read in the last minute stays cached for up to 60 s.
  for (const k of KV_KEYS) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${env.kv}/values/${k}`, {
      method: "GET",
      headers: process.env.CLOUDFLARE_API_TOKEN ? { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` } : {},
    });
    if (res.status === 404) fail(`kv ${k} is listed but not readable yet (KV caches misses up to 60 s): wait a minute and retry`);
  }
  try {
    const { bindings } = await cfJson<{ bindings: { type: string; name: string }[] }>(`/accounts/${account}/workers/scripts/${env.worker}/settings`);
    const set = new Set(bindings.filter((b) => b.type === "plain_text").map((b) => b.name));
    const unset = VAR_NAMES.filter((n) => !set.has(n));
    if (unset.length) fail(`${env.worker} lacks vars ${unset.join(", ")}: node scripts/site.ts vars ${envName} --apply`);
  } catch (err) {
    if (!/HTTP 404/.test(String(err))) throw err;
    if (!env.preview) fail(`${env.worker} does not exist: production Workers are never created from here`);
    console.log(`${env.worker} does not exist yet: first deploy. Set its vars right after.`);
  }
}

const run = (cmd: string, a: string[], extra: Record<string, string> = {}) =>
  execFileSync(cmd, a, { stdio: "inherit", env: { ...process.env, ...extra } });

if (apply) await preflight();
// The vite plugin copies .dev.vars into the build output; never ship the dev server's vars.
run("npx", ["--no", "--", "vite", "build"], { CLOUDFLARE_ENV: envName });
const leaked = execFileSync("find", ["dist", "-name", ".dev.vars*"], { encoding: "utf8" }).trim();
for (const f of leaked.split("\n").filter(Boolean)) rmSync(f);
// The deployed config must keep the dashboard vars and carry none of its own, or a deploy would
// wipe the site's settings (the vite plugin drops env-level keep_vars; wrangler.jsonc sets it top-level).
const redirect = JSON.parse(readFileSync(".wrangler/deploy/config.json", "utf8")) as { configPath: string };
const built = JSON.parse(readFileSync(`.wrangler/deploy/${redirect.configPath}`, "utf8"));
if (built.name !== env.worker) fail(`built config names ${built.name}, expected ${env.worker}`);
if (built.keep_vars !== true) fail("built config lacks keep_vars: true; a deploy would delete the site's vars");
if (built.vars && Object.keys(built.vars).length) fail("built config carries vars; they would overwrite the site's vars");
if (built.kv_namespaces?.[0]?.id !== env.kv) fail("built config has the wrong KV namespace");
run("npx", ["--no", "--", "wrangler", "deploy", ...(apply ? [] : ["--dry-run"])]);
if (!apply) console.log(`dry run for ${envName} OK. Add --apply to deploy${env.preview ? "" : " (and --production)"}.`);
