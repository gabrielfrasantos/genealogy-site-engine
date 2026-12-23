import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fitBoxes, fitPage, SCAN_FILE, type Box } from "../../src/lib/scans.ts";
import { validateSite } from "../../src/schema/validate.ts";
import { resetKeys } from "../../src/worker/access.ts";
import worker, { resetCache, type Env } from "../../src/worker/index.ts";
import { files } from "./fixture.ts";

const TEAM = "ventura";
const AUD = "a".repeat(64);
const f = files();
const bucket = { get: async (k: string) => (k === "batismos-1.svg" ? { body: "<svg/>" } : null) };

function env(over: Record<string, unknown> = {}): Env {
  const kv: Record<string, string> = { data: f.data, geo: f.geo, bounds: f.bounds, site: f.site, scans: f.scans };
  return { ...f.vars, SITE_KV: { get: async (k: string) => kv[k] ?? null }, SCANS: bucket, SCANS_ACCESS_TEAM: TEAM, SCANS_ACCESS_AUD: AUD, ...over } as unknown as Env;
}
const get = (path: string, headers: Record<string, string> = {}, e = env(), origin = "https://family.internal", method = "GET") =>
  (worker.fetch as (r: Request, e: Env) => Promise<Response>)(new Request(origin + path, { method, headers }), e);

let pair: CryptoKeyPair, other: CryptoKeyPair, jwk: JsonWebKey;
const alg = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const b64 = (b: string | ArrayBuffer) => Buffer.from(b as string).toString("base64url");
async function token(claims: Record<string, unknown> = {}, head: Record<string, unknown> = {}, key = pair.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: "RS256", kid: "k1", ...head }));
  const p = b64(JSON.stringify({ iss: `https://${TEAM}.cloudflareaccess.com`, aud: [AUD], exp: now + 600, nbf: now - 5, ...claims }));
  return `${h}.${p}.${b64(await crypto.subtle.sign(alg.name, key, new TextEncoder().encode(`${h}.${p}`)))}`;
}
const signed = async (...a: Parameters<typeof token>) => ({ "cf-access-jwt-assertion": await token(...a) });

beforeAll(async () => {
  pair = (await crypto.subtle.generateKey(alg, true, ["sign", "verify"])) as CryptoKeyPair;
  other = (await crypto.subtle.generateKey(alg, true, ["sign", "verify"])) as CryptoKeyPair;
  jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
});
beforeEach(() => {
  resetCache();
  resetKeys();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ keys: [{ ...jwk, kid: "k1" }] })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PATHS = ["/private/scans.json", "/private/scan/batismos-1.svg", "/private/login?p=DEMO-A08"];

describe("scans behind the sign-in", () => {
  it("refuses every private path without a token, and says nothing about the content", async () => {
    for (const p of PATHS) {
      const r = await get(p);
      expect(r.status, p).toBe(401);
      expect(r.headers.get("cache-control"), p).toBe("private, no-store");
      expect(await r.text()).toBe("Sign in to see the documents.");
    }
  });

  it("serves the list and the images to a signed-in visitor, never for a shared cache", async () => {
    const h = await signed();
    const list = await get(PATHS[0], h);
    expect(list.status).toBe(200);
    expect(await list.text()).toBe(f.scans);
    expect(list.headers.get("cache-control")).toBe("private, no-store");
    const img = await get(PATHS[1], h);
    expect(img.headers.get("content-type")).toBe("image/svg+xml");
    expect(img.headers.get("cache-control")).toMatch(/^private/);
    expect(img.headers.get("content-security-policy")).toContain("sandbox");
    expect((await get("/private/scan/missing.webp", h)).status).toBe(404);
    expect((await get("/private/scan/..%2Fdata", h)).status).toBe(404);
    expect(await (await get(PATHS[1], h, env(), undefined, "HEAD")).text()).toBe("");
  });

  it("accepts the Access cookie too", async () =>
    expect((await get(PATHS[0], { cookie: `a=1; CF_Authorization=${await token()}` })).status).toBe(200));

  it("refuses expired, foreign, forged and malformed tokens", async () => {
    const now = Math.floor(Date.now() / 1000);
    const bad: Record<string, Record<string, string>> = {
      expired: await signed({ exp: now - 1 }),
      "without expiry": await signed({ exp: undefined }),
      "not valid yet": await signed({ nbf: now + 3600 }),
      "other application": await signed({ aud: ["b".repeat(64)] }),
      "other team": await signed({ iss: "https://someone.cloudflareaccess.com" }),
      "other key": await signed({}, {}, other.privateKey),
      "unknown key id": await signed({}, { kid: "k2" }),
      "alg none": await signed({}, { alg: "none" }),
      garbage: { "cf-access-jwt-assertion": "a.b.c" },
    };
    for (const [why, h] of Object.entries(bad)) expect((await get(PATHS[0], h)).status, why).toBe(401);
  });

  it("refuses when the keys cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect((await get(PATHS[0], await signed())).status).toBe(401);
  });

  it("goes back to the person after the sign-in, and nowhere else", async () => {
    const h = await signed();
    const r = await get(PATHS[2], h);
    expect([r.status, r.headers.get("location")]).toEqual([302, "/#p/DEMO-A08"]);
    expect((await get("/private/login?p=//evil.test", h)).headers.get("location")).toBe("/");
  });

  it("is off, on the page too, unless both the bucket and Access are set", async () => {
    const h = await signed();
    for (const off of [{ SCANS: undefined }, { SCANS_ACCESS_AUD: undefined }, { SCANS_ACCESS_TEAM: "" }]) {
      resetCache();
      expect((await get(PATHS[0], h, env(off))).status).toBe(404);
      expect(await (await get("/", {}, env(off))).text()).not.toContain('"scans":true');
    }
  });

  it("opens without a sign-in on localhost only", async () => {
    const local = env({ SCANS_ACCESS_TEAM: undefined, SCANS_ACCESS_AUD: undefined, SCANS_OPEN_LOCAL: "1" });
    expect((await get(PATHS[0], {}, local, "http://localhost:8788")).status).toBe(200);
    expect((await get(PATHS[0], {}, local)).status).toBe(404);
    expect((await get(PATHS[0], {}, env({ SCANS_OPEN_LOCAL: "1" }))).status).toBe(401);
  });

  it("puts only the switch on the public page, not the scans", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('"scans":true');
    for (const s of JSON.parse(f.scans).scans) {
      expect(html).not.toContain(s.t);
      expect(html).not.toContain(s.pages[0].f);
    }
  });
});

describe("scan validation", () => {
  const issues = (change: (s: any) => void) => {
    const scans = JSON.parse(f.scans);
    change(scans.scans);
    return validateSite({ ...f, scans: JSON.stringify(scans) }).filter((i) => i.where.startsWith("scans"));
  };
  const errors = (change: (s: any) => void) => issues(change).filter((i) => i.level === "error").map((i) => i.message).join("; ");

  it("accepts the fixture", () => expect(issues(() => {})).toEqual([]));
  it("refuses papers of the living", () => expect(errors((s) => (s[0].people["DEMO-A02"] = []))).toMatch(/living/));
  it("warns on unknown people", () => expect(issues((s) => (s[0].people["DEMO-Z99"] = []))[0].level).toBe("warning"));
  it("refuses duplicates, missing pages, boxes outside the image and scans of nobody", () => {
    expect(errors((s) => (s[1].id = s[0].id))).toMatch(/duplicate/);
    expect(errors((s) => (s[0].people["DEMO-A08"][0].p = 5))).toMatch(/page 5/);
    expect(errors((s) => (s[0].people["DEMO-A08"][0].b = [0.5, 0, 0.6, 0.1]))).toMatch(/leaves the image/);
    expect(errors((s) => (s[0].people = {}))).toMatch(/nobody/);
  });
  it("refuses file names that are paths, scripts or personal", () => {
    for (const n of ["../a.webp", "a/b.webp", "A.webp", "a.html", "a.svg.js", ".webp", "José.jpg", "a b.jpg"]) expect(SCAN_FILE.test(n), n).toBe(false);
    expect(SCAN_FILE.test("doc-12_1.webp")).toBe(true);
  });
});

describe("viewer zoom", () => {
  const stage = { w: 1000, h: 700 }, page = { w: 1200, h: 1600 };
  const inside = (v: { x: number; y: number; z: number }, b: Box) => {
    expect(v.x + b[0] * page.w * v.z).toBeGreaterThanOrEqual(0);
    expect(v.y + b[1] * page.h * v.z).toBeGreaterThanOrEqual(0);
    expect(v.x + (b[0] + b[2]) * page.w * v.z).toBeLessThanOrEqual(stage.w);
    expect(v.y + (b[1] + b[3]) * page.h * v.z).toBeLessThanOrEqual(stage.h);
  };
  it("fits the whole page", () => inside(fitPage(stage, page), [0, 0, 1, 1]));
  it("zooms in on one entry, keeping all of it in view", () => {
    const b: Box = [0.1, 0.4, 0.5, 0.1];
    const v = fitBoxes(stage, page, [b]);
    expect(v.z).toBeGreaterThan(fitPage(stage, page).z);
    inside(v, b);
  });
  it("keeps every box of the person in view", () => {
    const bs: Box[] = [[0.1, 0.1, 0.2, 0.05], [0.6, 0.5, 0.2, 0.05]];
    const v = fitBoxes(stage, page, bs);
    bs.forEach((b) => inside(v, b));
  });
  it("does not blow up a tiny box, and shows the page when nothing is marked", () => {
    expect(fitBoxes(stage, page, [[0.5, 0.5, 0.001, 0.001]]).z).toBe(2);
    expect(fitBoxes(stage, page, [])).toEqual(fitPage(stage, page));
  });
});
