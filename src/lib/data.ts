/**
 * The family data format (KV key `data`), and the same decoding the page does (src/page/scripts/app.js).
 * Rows are positional arrays to keep the page small.
 */

/** [id, name, sex, living, gen, father, mother, birthYear, birthEstimated, region, path, memories, spouseOfRoot, events, sharedSources] */
export type PersonRow = [
  id: string,
  name: string,
  sex: "M" | "F" | "",
  living: 0 | 1,
  gen: number,
  father: number,
  mother: number,
  birthYear: number,
  birthEstimated: number,
  region: number,
  path: string,
  memories: number,
  spouseOfRoot: 0 | 1,
  events: EventRow[],
  sharedSources: number | null,
];
/** [code, year, place, date, placeLabel, related] */
export type EventRow = [code: string, year: number, place: number, date: string, placeLabel: string, related: number | string];
/** [title, url, archive, collection, kind, people, weak]; weak is 1 for a shared tree without evidence or a study whose link is unproven */
export type DocRow = [title: string, url: string, archive: number, collection: number, kind: string, people: number[], weak?: 1];
/** [name, lat, lon, region, mapped] */
export type PlaceRow = [name: string, lat: number, lon: number, region: number, mapped: number];
/** [layer, place, year, person] */
export type PointRow = [layer: string, place: number, year: number, person: number];
/** [person, from, to, year, documented] */
export type CrossRow = [person: number, from: number, to: number, year: number, documented: number];

export interface RawData {
  root: number;
  arch: string[];
  coll: string[];
  places: PlaceRow[];
  people: PersonRow[];
  docs: DocRow[];
  pts: PointRow[];
  cross: CrossRow[];
  /** Optional portraits: person id -> image data URL. */
  photos?: Record<string, string>;
}

export const EVENT_CODES = {
  B: "birth", C: "baptism", M: "marriage", R: "residence", O: "occupation", E: "departure",
  I: "arrival", D: "death", U: "burial", S: "rank", T: "nationality",
} as const;

export const DOC_KINDS = {
  b: "baptism", m: "marriage", d: "death", n: "birth", v: "civil", c: "church", p: "probate",
  g: "migration", s: "census", r: "research", o: "other",
} as const;

export interface LifeEvent {
  c: string;
  y?: number;
  p?: number;
  d?: string;
  pl?: string;
  x?: string;
}

export interface Person {
  id: string;
  n: string;
  s: string;
  L: number;
  g: number;
  f: string | null;
  m: string | null;
  by: number | null;
  bx: number;
  o: number;
  path: string;
  nm: number;
  ns: number | null | undefined;
  dx: number[];
  e: LifeEvent[];
  spouseOf?: string;
}

export interface Place {
  s: string;
  n: string;
  lat: number;
  lon: number;
  r: number;
  v: number;
}

export interface Doc {
  t: string;
  u: string | null;
  a: string;
  k: string;
  p: string[];
  c?: string;
  /** A weak source: see DocRow. */
  w?: true;
}

export interface Family {
  root: string;
  places: Place[];
  people: Record<string, Person>;
  docs: Doc[];
}

/** Document links are stored short: ~ark → FamilySearch record, ^id → FamilySearch Memories. */
export function docUrl(code: string): string | null {
  if (!code) return null;
  if (code[0] === "~") return "https://www.familysearch.org/ark:/61903/" + code.slice(1);
  if (code[0] === "^") return "https://www.familysearch.org/photos/artifacts/" + code.slice(1);
  return code;
}

/** The page's decoder, ported. */
export function decode(raw: RawData): Family {
  const ids = raw.people.map((p) => p[0]);
  const places = raw.places.map(([s, lat, lon, r, v]) => ({ s, n: s, lat, lon, r, v }));
  const people: Record<string, Person> = {};
  for (const [id, n, s, L, g, f, m, by, bx, o, path, nm, spouse, events, ns] of raw.people) {
    people[id] = {
      id, n, s, L, g,
      f: f >= 0 ? ids[f] : null,
      m: m >= 0 ? ids[m] : null,
      by: by || null,
      bx, o, path, nm, ns,
      dx: [],
      e: events.map(([c, y, p, d, pl, x]) => {
        const ev: LifeEvent = { c };
        if (y) ev.y = y;
        if (p >= 0) ev.p = p;
        if (d) ev.d = d;
        if (pl) ev.pl = pl;
        if (x !== "" && x != null) ev.x = typeof x === "number" ? ids[x] : x;
        return ev;
      }),
    };
    if (spouse) people[id].spouseOf = ids[raw.root];
  }
  const docs = raw.docs.map(([t, u, a, c, k, p, w], i) => {
    const doc: Doc = { t, u: docUrl(u), a: raw.arch[a], k: (DOC_KINDS as Record<string, string>)[k], p: p.map((x) => ids[x]) };
    if (c >= 0) doc.c = raw.coll[c];
    if (w) doc.w = true;
    for (const x of p) people[ids[x]].dx.push(i);
    return doc;
  });
  return { root: ids[raw.root], places, people, docs };
}
