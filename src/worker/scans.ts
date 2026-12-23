/**
 * The document scans, for signed-in family only. Everything here answers under /private/:
 *   /private/scans.json     KV key `scans` (titles, people, boxes)
 *   /private/scan/<file>    an image from the R2 bucket
 *   /private/login?p=<id>   Access signs the visitor in here; then back to that person
 * The public page never carries any of it, only the fact that the feature is on.
 */
import { isSignedIn, type AccessConfig } from "./access.ts";
import { SCAN_FILE } from "../lib/scans.ts";

export interface ScansEnv {
  SITE_KV: KVNamespace;
  /** Optional R2 bucket with the images. Without it the feature is off. */
  SCANS?: R2Bucket;
  SCANS_ACCESS_TEAM?: string;
  SCANS_ACCESS_AUD?: string;
  /** Local development only (.dev.vars): "1" skips the sign-in, and only on localhost. */
  SCANS_OPEN_LOCAL?: string;
}

const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml" };
const PRIVATE = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" };

const accessOf = (env: ScansEnv): AccessConfig | null =>
  env.SCANS_ACCESS_TEAM && env.SCANS_ACCESS_AUD ? { team: env.SCANS_ACCESS_TEAM, aud: env.SCANS_ACCESS_AUD } : null;
const isLocal = (url: URL, env: ScansEnv) => env.SCANS_OPEN_LOCAL === "1" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");

/** On only when there are images and a way to sign in: half a configuration shows nothing. */
export const scansOn = (url: URL, env: ScansEnv) => !!env.SCANS && (!!accessOf(env) || isLocal(url, env));

const plain = (body: string, status: number) => new Response(body, { status, headers: { ...PRIVATE, "content-type": "text/plain; charset=utf-8" } });

export async function scans(request: Request, url: URL, env: ScansEnv): Promise<Response> {
  const access = accessOf(env);
  if (!scansOn(url, env)) return plain("Not found", 404);
  if (!isLocal(url, env) && !(access && (await isSignedIn(request, access)))) return plain("Sign in to see the documents.", 401);

  const send = (body: BodyInit | null, headers: Record<string, string>) =>
    new Response(request.method === "HEAD" ? null : body, { headers: { ...PRIVATE, ...headers } });

  if (url.pathname === "/private/login") {
    const p = url.searchParams.get("p") ?? "";
    return new Response(null, { status: 302, headers: { ...PRIVATE, location: /^[A-Za-z0-9-]{1,40}$/.test(p) ? `/#p/${p}` : "/" } });
  }
  if (url.pathname === "/private/scans.json") {
    const list = await env.SITE_KV.get("scans");
    return send(list ?? '{"version":1,"scans":[]}', { "content-type": "application/json; charset=utf-8" });
  }
  const file = /^\/private\/scan\/([^/]+)$/.exec(url.pathname)?.[1];
  if (file && SCAN_FILE.test(file)) {
    const obj = await env.SCANS!.get(file);
    if (obj)
      return send(obj.body, {
        "content-type": TYPES[file.slice(file.lastIndexOf(".") + 1)],
        "cache-control": "private, max-age=3600",
        // An image opened on its own must not be able to run anything (SVG can carry scripts).
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      });
  }
  return plain("Not found", 404);
}
