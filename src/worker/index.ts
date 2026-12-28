import template from "virtual:page-template";
import { compile, render, type SiteContent } from "./render.ts";
import { scans, scansOn, type ScansEnv } from "./scans.ts";
import { VAR_NAMES, type SiteVars } from "./site.ts";

export interface Env extends SiteVars, ScansEnv {
  SITE_KV: KVNamespace;
}

/** Same headers as the original Workers. */
export const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=300",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

const KEYS = ["data", "geo", "bounds", "site"] as const;
/** Keys a site may lack: the page works without them. */
const OPTIONAL_KEYS = ["audit"] as const;
const compiled = compile(template);

/** Rendered page, kept for a minute per isolate so most requests skip KV. */
let memo: { html: string; at: number } | null = null;
const MEMO_MS = 60_000;

async function page(env: Env, withScans: boolean): Promise<string> {
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.html;
  const missingVars = VAR_NAMES.filter((k) => typeof env[k] !== "string" || env[k] === "");
  if (missingVars.length) throw new SiteError(`missing Worker vars: ${missingVars.join(", ")}`);
  const all = [...KEYS, ...OPTIONAL_KEYS];
  const values = await Promise.all(all.map((k) => env.SITE_KV.get(k)));
  const missing = KEYS.filter((_, i) => values[i] == null);
  if (missing.length) throw new SiteError(`missing KV keys: ${missing.join(", ")}`);
  const content = Object.fromEntries(all.flatMap((k, i) => (values[i] == null ? [] : [[k, values[i]]]))) as unknown as SiteContent;
  const html = render(compiled, content, env, { scans: withScans });
  memo = { html, at: Date.now() };
  return html;
}

class SiteError extends Error {}

/** For tests: forget the cached page. */
export const resetCache = () => {
  memo = null;
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    if (p === "" || p === "/" || p === "/index.html") {
      let html: string;
      try {
        html = await page(env, scansOn(url, env));
      } catch (e) {
        // Say what is missing in the log, not to visitors.
        console.error(e instanceof Error ? e.message : e);
        return new Response("This family site is not configured yet.", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" },
        });
      }
      return new Response(request.method === "HEAD" ? null : html, { headers: HEADERS });
    }
    if (p.startsWith("/private/")) return scans(request, url, env);
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  },
} satisfies ExportedHandler<Env>;
