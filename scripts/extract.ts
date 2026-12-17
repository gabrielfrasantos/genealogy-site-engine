/**
 * Phase 1: download the live genealogy Workers and split them into parts.
 *
 * Everything this writes goes to _source/ (git-ignored): it contains real family data.
 *
 *   NODE_USE_ENV_PROXY=1 node scripts/extract.ts [worker ...]
 *
 * Needs a Cloudflare API token with Workers Scripts read. In the cloud sessions
 * the proxy injects it; locally set CLOUDFLARE_API_TOKEN.
 * Pass --offline to re-split already downloaded _source/<worker>/worker.js files.
 */
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";

const API = "https://api.cloudflare.com/client/v4";
const DEFAULT_WORKERS = ["genealogia", "genealogia-frahiabergamasco"];
const OUT = "_source";

const args = process.argv.slice(2);
const offline = args.includes("--offline");
const workers = args.filter((a) => !a.startsWith("--"));
if (workers.length === 0) workers.push(...DEFAULT_WORKERS);

async function cf(path: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (process.env.CLOUDFLARE_API_TOKEN) headers.authorization = `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`;
  const res = await fetch(API + path, { headers });
  if (!res.ok) throw new Error(`GET ${path}: HTTP ${res.status}`);
  return res;
}

async function accountId(): Promise<string> {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const body = (await (await cf("/accounts")).json()) as { result: { id: string }[] };
  if (body.result.length !== 1) throw new Error("Set CLOUDFLARE_ACCOUNT_ID: the token sees several accounts");
  return body.result[0].id;
}

/** The content endpoint answers multipart/form-data; return the main module. */
async function download(account: string, worker: string): Promise<{ js: string; settings: unknown }> {
  const res = await cf(`/accounts/${account}/workers/scripts/${worker}/content/v2`);
  const form = await res.formData();
  const part = form.get("worker.js");
  if (!(part instanceof Blob)) throw new Error(`${worker}: no worker.js part in the upload`);
  const settings = (await (await cf(`/accounts/${account}/workers/scripts/${worker}/settings`)).json()) as {
    result: unknown;
  };
  return { js: await part.text(), settings: settings.result };
}

/** The live Workers are `const HTML = "<json string>";` followed by a small fetch handler. */
export function decodeWorker(js: string): { html: string; handler: string } {
  const nl = js.indexOf("\n");
  const first = js.slice(0, nl);
  const prefix = "const HTML = ";
  if (!first.startsWith(prefix) || !first.endsWith(";")) throw new Error("unexpected worker layout");
  return { html: JSON.parse(first.slice(prefix.length, -1)) as string, handler: js.slice(nl + 1) };
}

export interface Segment {
  kind: "markup" | "style" | "script" | "json";
  id?: string;
  file: string;
  bytes: number;
}

/**
 * Split the page into segments whose concatenation is the page, byte for byte.
 * Markup segments keep the <style>/<script> tags; the other segments are their contents.
 */
export function splitHtml(html: string): { segments: Segment[]; files: Map<string, string> } {
  const re = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  const segments: Segment[] = [];
  const files = new Map<string, string>();
  const used = new Map<string, number>();
  let pos = 0;
  let markupN = 0;
  const name = (base: string) => {
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  const push = (seg: Omit<Segment, "bytes">, text: string) => {
    segments.push({ ...seg, bytes: Buffer.byteLength(text) });
    files.set(seg.file, text);
  };
  const markup = (text: string) => {
    if (text) push({ kind: "markup", file: `markup/${String(++markupN).padStart(2, "0")}.html` }, text);
  };
  for (const m of html.matchAll(re)) {
    const [whole, tag, attrs, body] = m;
    const start = m.index!;
    if (!body) continue; // external <script src>: stays in markup
    const id = /\bid="([^"]+)"/.exec(attrs)?.[1];
    const isJson = /type="application\/json"/.test(attrs);
    const open = whole.slice(0, whole.indexOf(">") + 1);
    markup(html.slice(pos, start) + open);
    if (isJson) push({ kind: "json", id, file: `data/${name(id ?? "json")}.json` }, body);
    else if (tag === "style") push({ kind: "style", id, file: `css/${name(id ?? "style")}.css` }, body);
    else push({ kind: "script", id, file: `js/${name(id ?? "script")}.js` }, body);
    pos = start + whole.length - `</${tag}>`.length;
  }
  markup(html.slice(pos));
  return { segments, files };
}

async function main() {
  const account = offline ? "" : await accountId();
  for (const worker of workers) {
    const dir = join(OUT, worker);
    await mkdir(dir, { recursive: true });
    let js: string;
    if (offline) js = await readFile(join(dir, "worker.js"), "utf8");
    else {
      const got = await download(account, worker);
      js = got.js;
      await writeFile(join(dir, "worker.js"), js);
      await writeFile(join(dir, "settings.json"), JSON.stringify(got.settings, null, 2) + "\n");
    }
    const { html, handler } = decodeWorker(js);
    await writeFile(join(dir, "index.html"), html);
    await writeFile(join(dir, "handler.js"), handler);

    const parts = join(dir, "parts");
    await rm(parts, { recursive: true, force: true });
    const { segments, files } = splitHtml(html);
    for (const [file, text] of files) {
      await mkdir(join(parts, file, ".."), { recursive: true });
      await writeFile(join(parts, file), text);
    }
    await writeFile(join(parts, "manifest.json"), JSON.stringify(segments, null, 2) + "\n");

    const rebuilt = segments.map((s) => files.get(s.file)).join("");
    if (rebuilt !== html) throw new Error(`${worker}: split does not round-trip`);
    console.log(`${worker}: ${Buffer.byteLength(html)} bytes, ${segments.length} segments, round-trip OK`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
