/**
 * Who may see the scans: Cloudflare Access signs in the family at the edge and adds a signed token
 * to the request; this checks that token again, so a missing or misplaced Access rule shows nothing.
 * https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
 */
export interface AccessConfig {
  /** The Zero Trust team name: <team>.cloudflareaccess.com. */
  team: string;
  /** The Access application's audience tag. */
  aud: string;
}

type Jwk = JsonWebKey & { kid?: string };
const KEYS_MS = 60 * 60_000;
/** After an unknown key id, wait this long before asking for the keys again. */
const RETRY_MS = 60_000;
let keys: { team: string; at: number; jwks: Jwk[] } | null = null;
export const resetKeys = () => {
  keys = null;
};

async function findKey(team: string, kid: string, now: number): Promise<Jwk | undefined> {
  const cached = keys?.team === team ? keys : null;
  const hit = cached?.jwks.find((k) => k.kid === kid);
  if (cached && now - cached.at < (hit ? KEYS_MS : RETRY_MS)) return hit;
  const res = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access keys: HTTP ${res.status}`);
  keys = { team, at: now, jwks: ((await res.json()) as { keys: Jwk[] }).keys };
  return keys.jwks.find((k) => k.kid === kid);
}

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s))) as Record<string, unknown>;

export function tokenOf(request: Request): string | null {
  const header = request.headers.get("cf-access-jwt-assertion");
  if (header) return header;
  return /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? null;
}

/** True only for a token signed by this team, for this application, and still valid. */
export async function isSignedIn(request: Request, cfg: AccessConfig, now = Date.now()): Promise<boolean> {
  const token = tokenOf(request);
  if (!token) return false;
  try {
    const [h, p, s, extra] = token.split(".");
    if (!h || !p || !s || extra !== undefined) return false;
    const head = json(h);
    if (head.alg !== "RS256" || typeof head.kid !== "string") return false;
    const claims = json(p);
    const sec = now / 1000;
    if (claims.iss !== `https://${cfg.team}.cloudflareaccess.com`) return false;
    if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(cfg.aud)) return false;
    if (typeof claims.exp !== "number" || claims.exp <= sec) return false;
    if (typeof claims.nbf === "number" && claims.nbf > sec + 60) return false;
    const jwk = await findKey(cfg.team, head.kid, now);
    if (!jwk) return false;
    const alg = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, alg, false, ["verify"]);
    return await crypto.subtle.verify(alg.name, key, bytes(s), new TextEncoder().encode(`${h}.${p}`));
  } catch (e) {
    console.error("Access token check failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
