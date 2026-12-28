/**
 * Manage a deployed site's content: the KV data and the Worker vars.
 *
 *   node scripts/site.ts status   <env>                       # what is deployed, nothing written
 *   node scripts/site.ts download <env> [dir] [--force]       # KV + vars -> _sites/<site>/ (git-ignored)
 *   node scripts/site.ts upload   <env> [dir] [--apply] [--allow-errors]
 *   node scripts/site.ts vars     <env> [dir] [--apply]
 *   node scripts/site.ts images   <env> [dir] [--apply]       # [dir]/scans/* -> the site's R2 bucket (document scans)
 *   node scripts/site.ts kv-create <env> [--apply]            # create the env's KV namespace, write its id to wrangler.jsonc
 *
 * <env> is an environment of wrangler.jsonc (genealogia, genealogia-preview, frahiabergamasco, ...).
 * [dir] defaults to _sites/<site>, shared by a site and its preview: test on preview, then upload the same folder.
 * Without --apply every write command is a dry run that shows what would change.
 * Writes to a production env (no -preview suffix) need the owner's go-ahead: see CLAUDE.md.
 *
 * Output never prints family data: only key names, sizes, hashes and counts.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hasErrors, validateSite } from "../src/schema/validate.ts";
import { SCAN_FILE } from "../src/lib/scans.ts";
import { OPTIONAL_VAR_NAMES, VAR_NAMES } from "../src/worker/site.ts";
import { accountId, cf, cfJson } from "./lib/cf-api.ts";
import { siteEnvs } from "./lib/wrangler-config.ts";
import { loadSiteDir } from "./validate.ts";

export const KV_KEYS = ["data", "geo", "bounds", "site"] as const;
/** Keys a site may lack (the page works without them): uploaded when the file exists, never deleted. */
export const OPTIONAL_KV_KEYS = ["audit", "scans"] as const;

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [cmd, envName, dirArg] = args.filter((a) => !a.startsWith("--"));

const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const kb = (s: string) => `${(Buffer.byteLength(s) / 1024).toFixed(1)} KB`;

function envOf(name: string | undefined) {
  const envs = siteEnvs();
  if (!name || !envs[name]) throw new Error(`unknown env "${name}". Known: ${Object.keys(envs).join(", ")}`);
  const e = envs[name];
  return { name, ...e, site: name.replace(/-preview$/, ""), production: !e.preview };
}

function needKv(e: ReturnType<typeof envOf>) {
  if (e.kv.startsWith("TODO")) throw new Error(`${e.name} has no KV namespace yet: node scripts/site.ts kv-create ${e.name}`);
  return e.kv;
}

/** Key names via the list endpoint, which is not cached. */
async function listKv(account: string, ns: string): Promise<Set<string>> {
  return new Set((await cfJson<{ name: string }[]>(`/accounts/${account}/storage/kv/namespaces/${ns}/keys?limit=1000`)).map((k) => k.name));
}

/**
 * Read a value. Only call it for keys that exist (see listKv): KV caches a "not found" answer for
 * up to 60 s, so reading a key just before creating it keeps the site on its 503 page for a minute.
 */
async function readKv(account: string, ns: string, key: string): Promise<string | null> {
  try {
    return await (await cf(`/accounts/${account}/storage/kv/namespaces/${ns}/values/${key}`)).text();
  } catch (err) {
    if (/HTTP 404/.test(String(err))) return null;
    throw err;
  }
}

type Binding = { type: string; name: string; text?: string; [k: string]: unknown };

async function workerBindings(account: string, worker: string): Promise<Binding[] | null> {
  try {
    return (await cfJson<{ bindings: Binding[] }>(`/accounts/${account}/workers/scripts/${worker}/settings`)).bindings;
  } catch (err) {
    if (/HTTP 404/.test(String(err))) return null;
    throw err;
  }
}

const plainVars = (b: Binding[]) => Object.fromEntries(b.filter((x) => x.type === "plain_text").map((x) => [x.name, x.text ?? ""]));

async function status(e: ReturnType<typeof envOf>) {
  const account = await accountId();
  console.log(`${e.name}: Worker ${e.worker}${e.production ? " (PRODUCTION)" : ""}`);
  const b = await workerBindings(account, e.worker);
  if (b && e.preview) {
    const { subdomain } = await cfJson<{ subdomain: string }>(`/accounts/${account}/workers/subdomain`);
    console.log(`  URL: https://${e.worker}.${subdomain}.workers.dev/`);
  }
  if (!b) console.log("  Worker: not deployed");
  else {
    const kvb = b.find((x) => x.type === "kv_namespace" && x.name === "SITE_KV");
    console.log(`  KV binding: ${kvb ? `SITE_KV -> ${kvb.namespace_id}${kvb.namespace_id === e.kv ? "" : ` (wrangler.jsonc says ${e.kv})`}` : "none"}`);
    const vars = plainVars(b);
    for (const v of VAR_NAMES) console.log(`  var ${v}: ${v in vars ? `set (${vars[v].length} chars)` : "MISSING"}`);
  }
  if (e.kv.startsWith("TODO")) return console.log("  KV namespace: not created");
  const present = await listKv(account, e.kv);
  for (const k of KV_KEYS) {
    const v = present.has(k) ? await readKv(account, e.kv, k) : null;
    console.log(`  kv ${k}: ${v == null ? "MISSING" : `${kb(v)} ${hash(v)}`}`);
  }
  for (const k of OPTIONAL_KV_KEYS) {
    const v = present.has(k) ? await readKv(account, e.kv, k) : null;
    console.log(`  kv ${k}: ${v == null ? "not set (optional)" : `${kb(v)} ${hash(v)}`}`);
  }
}

async function download(e: ReturnType<typeof envOf>, dir: string) {
  const account = await accountId();
  if (KV_KEYS.some((k) => existsSync(join(dir, `${k}.json`))) && !flags.has("--force"))
    throw new Error(`${dir} already has data; pass --force to overwrite it`);
  mkdirSync(dir, { recursive: true });
  for (const k of KV_KEYS) {
    const v = await readKv(account, needKv(e), k);
    if (v == null) throw new Error(`kv ${k} is missing in ${e.name}`);
    writeFileSync(join(dir, `${k}.json`), v);
    console.log(`  ${k}.json  ${kb(v)} ${hash(v)}`);
  }
  const present = await listKv(account, needKv(e));
  for (const k of OPTIONAL_KV_KEYS) {
    if (!present.has(k)) continue;
    const v = await readKv(account, needKv(e), k);
    if (v == null) continue;
    writeFileSync(join(dir, `${k}.json`), v);
    console.log(`  ${k}.json  ${kb(v)} ${hash(v)}`);
  }
  const b = await workerBindings(account, e.worker);
  if (b) {
    const all = plainVars(b);
    writeFileSync(join(dir, "vars.json"), JSON.stringify(Object.fromEntries([...VAR_NAMES, ...OPTIONAL_VAR_NAMES].filter((n) => n in all).map((n) => [n, all[n]])), null, 2) + "\n");
    console.log("  vars.json");
  }
  console.log(`${e.name} -> ${dir}`);
}

function checkLocal(dir: string) {
  const issues = validateSite(loadSiteDir(dir));
  const errors = issues.filter((i) => i.level === "error").length;
  console.log(`validate ${dir}: ${errors} error(s), ${issues.length - errors} warning(s) (node scripts/validate.ts ${dir} lists them)`);
  if (hasErrors(issues) && !flags.has("--allow-errors"))
    throw new Error("validation failed; fix the data, or pass --allow-errors once the owner has accepted these errors");
}

async function upload(e: ReturnType<typeof envOf>, dir: string) {
  checkLocal(dir);
  const account = await accountId();
  const ns = needKv(e);
  const put: { key: string; value: string }[] = [];
  const present = await listKv(account, ns);
  const keys: string[] = [...KV_KEYS, ...OPTIONAL_KV_KEYS.filter((k) => existsSync(join(dir, `${k}.json`)))];
  for (const k of keys) {
    const local = readFileSync(join(dir, `${k}.json`), "utf8");
    const remote = present.has(k) ? await readKv(account, ns, k) : null;
    const same = remote === local;
    console.log(`  ${k}: ${kb(local)} ${hash(local)}  ${remote == null ? "new" : same ? "unchanged" : `changed (was ${hash(remote)})`}`);
    if (!same) put.push({ key: k, value: local });
  }
  if (put.length === 0) return console.log("nothing to upload");
  if (!flags.has("--apply")) return console.log(`dry run: ${put.length} key(s) would be written to ${e.name}. Add --apply to write.`);
  await cf(`/accounts/${account}/storage/kv/namespaces/${ns}/bulk`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(put),
  });
  console.log(`wrote ${put.map((p) => p.key).join(", ")} to ${e.name}. The page caches for up to 60 s per isolate, plus 300 s at the edge.`);
}

async function vars(e: ReturnType<typeof envOf>, dir: string) {
  checkLocal(dir);
  const file = join(dir, "vars.json");
  const want = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  const account = await accountId();
  const b = await workerBindings(account, e.worker);
  if (!b) throw new Error(`${e.worker} is not deployed yet: deploy it first (node scripts/deploy.ts ${e.name})`);
  const have = plainVars(b);
  // Optional vars are managed only when the file has them; otherwise they stay as they are.
  const names: string[] = [...VAR_NAMES, ...OPTIONAL_VAR_NAMES.filter((n) => n in want)];
  const changed = names.filter((n) => have[n] !== want[n]);
  for (const n of names) console.log(`  ${n}: ${!(n in have) ? "new" : changed.includes(n) ? "changed" : "unchanged"}`);
  if (changed.length === 0) return console.log("nothing to change");
  if (!flags.has("--apply")) return console.log(`dry run: ${changed.length} var(s) would change on ${e.worker}. Add --apply to write.`);
  // PATCH replaces the whole binding list: keep every other binding as it is.
  const bindings = [
    ...b.filter((x) => !(x.type === "plain_text" && names.includes(x.name))).map((x) => (x.type === "secret_text" ? { type: "inherit", name: x.name } : x)),
    ...names.map((n) => ({ type: "plain_text", name: n, text: want[n] })),
  ];
  const form = new FormData();
  form.set("settings", new Blob([JSON.stringify({ bindings })], { type: "application/json" }));
  await cf(`/accounts/${account}/workers/scripts/${e.worker}/settings`, { method: "PATCH", body: form });
  console.log(`updated ${changed.join(", ")} on ${e.worker}`);
}

const MIME: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml" };

/** Upload the scan images that are new or changed. Never deletes: it only counts what the bucket has and the folder lacks. */
async function images(e: ReturnType<typeof envOf>, dir: string) {
  checkLocal(dir);
  if (!e.bucket) throw new Error(`${e.name} has no r2_buckets binding in wrangler.jsonc yet (see the comment there)`);
  const folder = join(dir, "scans");
  const files = existsSync(folder) ? readdirSync(folder).filter((f) => SCAN_FILE.test(f)) : [];
  const { scans } = JSON.parse(readFileSync(join(dir, "scans.json"), "utf8")) as { scans: { pages: { f: string; th?: string }[] }[] };
  const used = new Set(scans.flatMap((s) => s.pages.flatMap((p) => (p.th ? [p.f, p.th] : [p.f]))));
  const lacking = [...used].filter((f) => !files.includes(f)).length;
  if (lacking) throw new Error(`${lacking} image(s) named in scans.json are not in ${folder}`);

  const account = await accountId();
  const base = `/accounts/${account}/r2/buckets/${e.bucket}/objects`;
  const remote = new Map<string, string>();
  for (let cursor = ""; ; ) {
    const page = (await (await cf(`${base}?per_page=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)).json()) as {
      result: { key: string; etag: string }[];
      result_info?: { cursor?: string; is_truncated?: boolean };
    };
    for (const o of page.result) remote.set(o.key, o.etag.replaceAll('"', ""));
    if (!page.result_info?.is_truncated || !page.result_info.cursor) break;
    cursor = page.result_info.cursor;
  }
  const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
  const put = [...used].filter((f) => remote.get(f) !== md5(readFileSync(join(folder, f))));
  const mb = put.reduce((n, f) => n + readFileSync(join(folder, f)).length, 0) / 1e6;
  console.log(`  ${used.size} image(s) in use, ${put.length} to upload (${mb.toFixed(1)} MB), ${[...remote.keys()].filter((k) => !used.has(k)).length} in the bucket no longer used`);
  if (put.length === 0) return console.log("nothing to upload");
  if (!flags.has("--apply")) return console.log(`dry run: nothing written to ${e.bucket}. Add --apply to write.`);
  const send = async (f: string) => {
    await cf(`${base}/${f}`, { method: "PUT", headers: { "content-type": MIME[f.slice(f.lastIndexOf(".") + 1)] }, body: new Uint8Array(readFileSync(join(folder, f))) });
  };
  for (let i = 0; i < put.length; i += 4) await Promise.all(put.slice(i, i + 4).map(send));
  console.log(`uploaded ${put.length} image(s) to ${e.bucket}`);
}

async function kvCreate(e: ReturnType<typeof envOf>) {
  if (!e.kv.startsWith("TODO")) return console.log(`${e.name} already has KV namespace ${e.kv}`);
  const title = `genealogy-${e.name}`;
  if (!flags.has("--apply")) return console.log(`dry run: would create KV namespace "${title}" and write its id to wrangler.jsonc. Add --apply.`);
  const account = await accountId();
  const existing = (await cfJson<{ id: string; title: string }[]>(`/accounts/${account}/storage/kv/namespaces?per_page=100`)).find((n) => n.title === title);
  const id = existing?.id ?? (await cfJson<{ id: string }>(`/accounts/${account}/storage/kv/namespaces`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title }),
  })).id;
  const cfg = readFileSync("wrangler.jsonc", "utf8");
  writeFileSync("wrangler.jsonc", cfg.replace(`"${e.kv}"`, `"${id}"`));
  console.log(`${existing ? "found" : "created"} KV namespace ${title} = ${id}; wrangler.jsonc updated (commit it)`);
}

async function main() {
  const e = envOf(envName);
  const dir = dirArg ?? join("_sites", e.site);
  if (e.production && flags.has("--apply") && cmd !== "kv-create")
    console.log(`*** writing to PRODUCTION (${e.worker}) ***`);
  switch (cmd) {
    case "status": return status(e);
    case "download": return download(e, dir);
    case "upload": return upload(e, dir);
    case "vars": return vars(e, dir);
    case "images": return images(e, dir);
    case "kv-create": return kvCreate(e);
    default: throw new Error(`unknown command "${cmd}": status | download | upload | vars | images | kv-create`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((err) => {
    console.error(String(err instanceof Error ? err.message : err));
    process.exit(1);
  });
