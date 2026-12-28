/** Guards on wrangler.jsonc: a wrong value here breaks the live sites or wipes their settings. */
import { describe, expect, it } from "vitest";
import { readWranglerConfig, siteEnvs } from "../../scripts/lib/wrangler-config.ts";
import { VAR_NAMES } from "../../src/worker/site.ts";

const cfg = readWranglerConfig();

describe("wrangler.jsonc", () => {
  it("keeps the Worker names that gfdossantos-root's service bindings point at", () => {
    expect(siteEnvs().genealogia.worker).toBe("genealogia");
    expect(siteEnvs().frahiabergamasco.worker).toBe("genealogia-frahiabergamasco");
  });

  it("keeps dashboard vars across deploys (top level: the vite build drops env-level keys)", () => {
    expect(cfg.keep_vars).toBe(true);
  });

  it("deploys no vars to a real site", () => {
    for (const [name, env] of Object.entries<any>(cfg.env)) expect(env.vars, name).toEqual({});
  });

  it("has the fictional family's vars at the top level only", () => {
    expect(Object.keys(cfg.vars).sort()).toEqual([...VAR_NAMES].sort());
    expect(cfg.vars.ROOT_FULL_NAME).toBe("Clara Ventura");
  });

  it("never opens the document scans without a sign-in", () => {
    // SCANS_OPEN_LOCAL belongs in .dev.vars only (written by local-seed, which deploy.ts strips).
    expect(JSON.stringify(cfg)).not.toContain("SCANS_OPEN_LOCAL");
  });

  it("gives every env its own KV namespace", () => {
    const ids = Object.values(siteEnvs()).map((e) => e.kv);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(cfg.kv_namespaces[0].id);
  });

  it("exposes production on no public URL; previews on workers.dev only", () => {
    for (const [name, env] of Object.entries<any>(cfg.env)) {
      expect(env.preview_urls, name).toBe(false);
      expect(env.routes, name).toBeUndefined();
      expect(env.workers_dev, name).toBe(name.endsWith("-preview"));
      if (name.endsWith("-preview")) expect(env.name, name).toBe(`${siteEnvs()[name.replace(/-preview$/, "")].worker}-preview`);
    }
  });
});
