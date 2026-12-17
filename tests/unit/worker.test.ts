import { beforeEach, describe, expect, it } from "vitest";
import worker, { HEADERS, resetCache, type Env } from "../../src/worker/index.ts";
import { files } from "./fixture.ts";

function env(over: Partial<Record<string, string | null>> = {}, varsOver: Record<string, string> = {}): Env {
  const f = files();
  const kv: Record<string, string | null> = { data: f.data, geo: f.geo, bounds: f.bounds, site: f.site, ...over };
  return { ...(f.vars as unknown as Env), ...varsOver, SITE_KV: { get: async (k: string) => kv[k] ?? null } as unknown as KVNamespace };
}
const get = (path: string, e = env(), method = "GET") => (worker.fetch as (r: Request, e: Env) => Promise<Response>)(new Request("https://x.test" + path, { method }), e);

beforeEach(() => resetCache());

describe("worker", () => {
  it("serves the page on /, with the original headers", async () => {
    const r = await get("/");
    expect(r.status).toBe(200);
    for (const [k, v] of Object.entries(HEADERS)) expect(r.headers.get(k)).toBe(v);
    const html = await r.text();
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<title>Genealogia</title>");
    expect(html).not.toMatch(/\{\{(slot|include):/);
    for (const id of ["data", "geo", "bounds", "site"]) expect(html).toContain(`<script type="application/json" id="${id}">`);
  });

  it("serves /index.html too", async () => expect((await get("/index.html")).status).toBe(200));
  it("answers HEAD without a body", async () => {
    const r = await get("/", env(), "HEAD");
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("");
  });
  it("404s anything else", async () => expect((await get("/family")).status).toBe(404));
  it("405s other methods", async () => {
    const r = await get("/", env(), "POST");
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("GET, HEAD");
  });
  it("503s, without details, when KV is missing a key", async () => {
    const r = await get("/", env({ site: null }));
    expect(r.status).toBe(503);
    const body = await r.text();
    expect(body).not.toMatch(/KV|missing|key/i);
  });
  it("503s when a var is missing", async () => expect((await get("/", env({}, { ROOT_NAME: "" }))).status).toBe(503));
  it("keeps the rendered page for a while", async () => {
    let reads = 0;
    const e = env();
    const inner = e.SITE_KV.get.bind(e.SITE_KV);
    e.SITE_KV = { get: async (k: string) => (reads++, inner(k)) } as unknown as KVNamespace;
    await get("/", e);
    await get("/", e);
    expect(reads).toBe(5); // four keys and the optional audit, once
  });
  it("works without the optional audit key, and inlines it when present", async () => {
    const without = await (await get("/")).text();
    expect(without).toContain('<script type="application/json" id="audit">null</script>');
    resetCache();
    const audit = JSON.stringify({ version: 1, people: {} });
    const withIt = await (await get("/", env({ audit }))).text();
    expect(withIt).toContain(`<script type="application/json" id="audit">${audit}</script>`);
  });
  it("still 503s for a missing required key when the audit is there", async () =>
    expect((await get("/", env({ data: null, audit: "{}" }))).status).toBe(503));
});
