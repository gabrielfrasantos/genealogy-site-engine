/** The per-site settings kept in Worker vars. Small, and editable in the dashboard. */
export interface SiteVars {
  SITE_TITLE: string;
  SITE_DESCRIPTION: string;
  ROOT_NAME: string;
  ROOT_FULL_NAME: string;
  /** JSON array of region colours, e.g. ["#24539f","#1d9a7e"]: one per region, in region order. */
  PALETTE: string;
}

export const VAR_NAMES = ["SITE_TITLE", "SITE_DESCRIPTION", "ROOT_NAME", "ROOT_FULL_NAME", "PALETTE"] as const;

/** Vars a site may lack: who may see the document scans (see access.ts). Not secret. */
export const OPTIONAL_VAR_NAMES = ["SCANS_ACCESS_TEAM", "SCANS_ACCESS_AUD"] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

export function parsePalette(raw: string): string[] {
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    throw new Error("PALETTE is not JSON");
  }
  if (!Array.isArray(p) || p.length === 0 || !p.every((c) => typeof c === "string" && HEX.test(c)))
    throw new Error('PALETTE must be a JSON array of "#rrggbb" colours');
  return p;
}

/** Replace {root} and {rootFull} in every string of a value. */
export function fillNames<T>(value: T, vars: Pick<SiteVars, "ROOT_NAME" | "ROOT_FULL_NAME">): T {
  const fill = (s: string) => s.replaceAll("{rootFull}", vars.ROOT_FULL_NAME).replaceAll("{root}", vars.ROOT_NAME);
  const walk = (v: unknown): unknown =>
    typeof v === "string"
      ? fill(v)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(value) as T;
}

/** What the page reads from <script id="site">: KV content, with names and colours from vars. */
export function buildSite(kvSite: Record<string, any>, vars: SiteVars): Record<string, any> {
  const text = fillNames(kvSite.text, vars);
  return {
    ...kvSite,
    root: { name: vars.ROOT_NAME, fullName: vars.ROOT_FULL_NAME },
    text,
    map: { ...kvSite.map, palette: parsePalette(vars.PALETTE) },
  };
}
