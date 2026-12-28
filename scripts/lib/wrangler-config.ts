import { readFileSync } from "node:fs";

/** wrangler.jsonc as an object (comments and trailing commas removed). */
export function readWranglerConfig(file = "wrangler.jsonc"): Record<string, any> {
  const text = readFileSync(file, "utf8");
  let out = "";
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") while (i < text.length && text[i] !== "\n") i++;
    else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i) + 1;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/** The fictional family's vars (top level of wrangler.jsonc). */
export const fixtureVars = () => readWranglerConfig().vars as Record<string, string>;

/** The environments that deploy a site: name → Worker name and KV namespace id. */
export function siteEnvs(): Record<string, { worker: string; kv: string; bucket?: string; preview: boolean }> {
  const env = readWranglerConfig().env as Record<string, any>;
  return Object.fromEntries(
    Object.entries(env).map(([k, v]) => [k, { worker: v.name, kv: v.kv_namespaces[0].id, bucket: v.r2_buckets?.[0]?.bucket_name, preview: k.endsWith("-preview") }]),
  );
}
