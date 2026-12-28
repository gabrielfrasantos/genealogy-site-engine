import { z } from "zod";
import { SCAN_FILE } from "../lib/scans.ts";

const idx = z.number().int().min(-1);
const year = z.number().int().min(0);

export const EventRow = z.tuple([
  z.string().regex(/^[BCMROEIDUST]$/, "unknown event code"),
  year,
  idx,
  z.string(),
  z.string(),
  z.union([z.number().int().min(0), z.string()]),
]);

export const PersonRow = z.tuple([
  z.string().min(1),
  z.string().min(1, "person without a name"),
  z.enum(["M", "F", ""]),
  z.union([z.literal(0), z.literal(1)]),
  z.number().int().min(0),
  idx,
  idx,
  year,
  z.number().int().min(0).max(1),
  idx,
  z.string().regex(/^[FM]*$/, "path is made of F and M"),
  z.number().int().min(0),
  z.union([z.literal(0), z.literal(1)]),
  z.array(EventRow),
  z.number().int().min(0).nullable(),
]);

export const DataSchema = z.object({
  root: z.number().int().min(0),
  arch: z.array(z.string()),
  coll: z.array(z.string()),
  places: z.array(z.tuple([z.string().min(1), z.number().min(-90).max(90), z.number().min(-180).max(180), idx, z.number().int().min(0).max(1)])),
  people: z.array(PersonRow).min(1),
  docs: z.array(z.tuple([z.string().min(1), z.string(), z.number().int().min(0), idx, z.string().regex(/^[bmdnvcpgsro]$/, "unknown document kind"), z.array(z.number().int().min(0)).min(1, "document attached to nobody"),
    /** 1: a weak source, that is a shared tree without evidence or a study whose link is unproven. */ z.literal(1).optional()])),
  pts: z.array(z.tuple([z.string(), z.number().int().min(0), year, z.number().int().min(0)])),
  cross: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0), z.number().int().min(0), year, z.number().int().min(0).max(1)])),
  /** Optional portraits, keyed by person id: small inline images (data URLs), shown in the tree nodes and the profile panel. */
  photos: z.record(z.string(), z.string().regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/, "photo must be a base64 webp, jpeg or png data URL")).optional(),
});

const GeoCollection = z.object({ type: z.literal("FeatureCollection"), features: z.array(z.object({ type: z.literal("Feature") }).passthrough()) });
export const GeoSchema = z.object({ pt: GeoCollection, br: GeoCollection });

/** Historical boundaries: s (state) and m (municipalities) lines and l (labels) per year; "@1900" reuses another year. */
export const BoundsSchema = z.object({
  s: z.record(z.string().regex(/^\d{4}$/), z.string()),
  m: z.record(z.string().regex(/^\d{4}$/), z.string()),
  l: z.record(z.string().regex(/^\d{4}$/), z.string()),
});

/** Texts that differ per site, for one language. Use {root} and {rootFull} for the root person's names; {0}, {1}... for numbers the page fills in. */
export const SiteText = z.object({
  docTitle: z.string(),
  lede: z.string(),
  inferred: z.string(),
  treeIntro: z.string(),
  fanDesc: z.string(),
  fanNote: z.string(),
  regions: z.array(z.string()).min(1),
  regionsD: z.array(z.string()),
  regionsXp: z.array(z.string()).optional(),
  toRoot: z.string(),
  crumbsAria: z.string(),
  docIntro: z.string(),
  searchPh: z.string(),
  srcNote: z.string(),
  foot2: z.string(),
  foot3: z.string(),
  histMun: z.string(),
  rel: z.object({ root: z.string(), wife: z.string(), pat: z.string(), mat: z.string() }),
  labels: z.record(z.string(), z.string()),
});

const Quote = z.object({ t: z.string(), a: z.string(), w: z.string(), pub: z.string(), p: z.string(), u: z.string(), k: z.string(), i: z.string() }).passthrough();

export const EraSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  a: z.number().int(),
  b: z.number().int(),
  o: z.number().int().min(-1),
  t: z.string().min(1),
  re: z.string().min(1),
  draft: z.boolean().optional(),
  q: z.array(Quote),
  miss: z.array(z.object({ a: z.string(), w: z.string(), why: z.string() }).passthrough()),
  src: z.array(z.object({ t: z.string(), u: z.string(), d: z.string() }).passthrough()),
});

export const SiteSchema = z.object({
  text: z.object({ pt: SiteText, en: SiteText }),
  map: z.object({
    bounds: z.tuple([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number()])]),
    hideCountries: z.array(z.string()),
    highlightStates: z.array(z.string()),
    labels: z.array(z.tuple([z.string().min(1), z.number(), z.number(), z.string()])),
  }),
  eras: z.array(EraSchema),
  defaultEra: z.string(),
  placeNamesPt: z.array(z.tuple([z.string(), z.string().regex(/^[gimsuy]*$/), z.string()])),
  /** FamilySearch id → [pt, en] note on a notable ancestor. */
  notable: z.record(z.string(), z.tuple([z.string(), z.string()])),
  /**
   * FamilySearch id → [summary, source, names, kind] for people who held others in bondage.
   * kind: "enslaved" (default when absent), "indigenous" (Indigenous captives or "administrados"), or "both".
   */
  slv: z.record(
    z.string(),
    z.union([
      z.tuple([z.string(), z.string(), z.string()]),
      z.tuple([z.string(), z.string(), z.string(), z.enum(["enslaved", "indigenous", "both"])]),
    ]),
  ),
});

export const VarsSchema = z.object({
  SITE_TITLE: z.string().min(1),
  SITE_DESCRIPTION: z.string().min(1),
  ROOT_NAME: z.string().min(1),
  ROOT_FULL_NAME: z.string().min(1),
  PALETTE: z.string(),
  SCANS_ACCESS_TEAM: z.string().regex(/^[a-z0-9-]+$/, "the team name only, without .cloudflareaccess.com").optional(),
  SCANS_ACCESS_AUD: z.string().regex(/^[0-9a-f]{64}$/, "the application audience (AUD) tag: 64 hex characters").optional(),
});

/**
 * Optional KV key `scans`: document images, shown to signed-in family only (never inlined in the page).
 * The files themselves are in the site's R2 bucket (binding SCANS).
 */
const fraction = z.number().min(0).max(1);
export const ScanSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  t: z.string().min(1),
  d: z.string().optional(),
  k: z.string().regex(/^[bmdnvcpgsro]$/, "unknown document kind"),
  /** Where to find it: archive or owner, collection, place inside it (book, folio, image), and the link in the short form of data.docs. */
  src: z.string().min(1).optional(),
  coll: z.string().min(1).optional(),
  at: z.string().min(1).optional(),
  u: z.string().min(1).optional(),
  /** What is still unknown or missing about the source, in words. */
  todo: z.string().min(1).optional(),
  pages: z.array(z.object({
    f: z.string().regex(SCAN_FILE, "image name: lower-case letters, digits, - and _, then .webp, .jpg, .png or .svg"),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
    /** Smaller copy for the list. */
    th: z.string().regex(SCAN_FILE).optional(),
    /** Link to the original file (the owner's Drive, for example). */
    o: z.string().url().startsWith("https://").optional(),
  })).min(1),
  /** Person id → where they are; an empty list means somewhere in the document, not marked yet. */
  people: z.record(z.string(), z.array(z.object({
    p: z.number().int().min(0),
    b: z.tuple([fraction, fraction, z.number().positive().max(1), z.number().positive().max(1)]),
    draft: z.boolean().optional(),
  }))),
});
export const ScansSchema = z.object({ version: z.literal(1), scans: z.array(ScanSchema) });
export type ScansJson = z.infer<typeof ScansSchema>;

/**
 * Optional KV key `audit`: the per-person audit written by family-search-audit (`--export-site`,
 * format version 1), trimmed by scripts/audit-import.ts. Keyed by FamilySearch id.
 */
const score = z.number().min(0).max(10);
export const AuditPersonSchema = z.object({
  score,
  label: z.string(),
  document: z.number().min(0).max(4),
  consistency: z.number().min(0).max(4),
  link: z.number().min(0).max(2),
  line: z.number().min(0).max(1).optional(),
  generation: z.number().int().min(1).optional(),
  parentsNamed: z.array(z.string()),
  partial: z.boolean(),
  problems: z.array(z.object({ severity: z.enum(["error", "warning"]), code: z.string(), message: z.string() })),
  leads: z.array(z.object({ title: z.string(), why: z.string().optional(), priority: z.number().int(), url: z.string() })),
});
export const AuditSchema = z.object({
  version: z.literal(1),
  tool: z.string(),
  created: z.string(),
  mode: z.enum(["tree", "family"]),
  root: z.string(),
  people: z.record(z.string(), AuditPersonSchema),
});

export type AuditJson = z.infer<typeof AuditSchema>;
export type SiteJson = z.infer<typeof SiteSchema>;
export type DataJson = z.infer<typeof DataSchema>;
