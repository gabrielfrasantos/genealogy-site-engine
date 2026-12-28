/**
 * Validation of one site's content before it goes to KV: structure (zod) and meaning
 * (missing parents, impossible dates, broken references). Errors block an upload; warnings do not.
 */
import { z } from "zod";
import { parsePalette } from "../worker/site.ts";
import { AuditSchema, BoundsSchema, DataSchema, GeoSchema, ScansSchema, SiteSchema, VarsSchema, type DataJson, type ScansJson, type SiteJson } from "./schemas.ts";

export interface Issue {
  level: "error" | "warning";
  where: string;
  message: string;
}

export interface SiteFiles {
  data: string;
  geo: string;
  bounds: string;
  site: string;
  vars: Record<string, string>;
  /** Optional: the family-search-audit export (KV key `audit`). */
  audit?: string;
  /** Optional: document scans for signed-in family (KV key `scans`). */
  scans?: string;
}

/** Plausible ages: below or above these, a warning (a parent born after the child is an error). */
const MIN_PARENT_AGE = 12;
const MAX_MOTHER_AGE = 55;
const MAX_FATHER_AGE = 80;
const MAX_AGE = 110;

function parseJson(name: string, text: string, issues: Issue[]): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    issues.push({ level: "error", where: name, message: `not valid JSON: ${(e as Error).message}` });
    return undefined;
  }
}

function check<T>(name: string, schema: z.ZodType<T>, value: unknown, issues: Issue[]): T | undefined {
  if (value === undefined) return undefined;
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  for (const i of r.error.issues.slice(0, 50))
    issues.push({ level: "error", where: `${name}${i.path.length ? "." + i.path.join(".") : ""}`, message: i.message });
  if (r.error.issues.length > 50) issues.push({ level: "error", where: name, message: `…and ${r.error.issues.length - 50} more` });
  return undefined;
}

export function validateSite(files: SiteFiles, now = new Date()): Issue[] {
  const issues: Issue[] = [];
  const data = check("data", DataSchema, parseJson("data", files.data, issues), issues);
  check("geo", GeoSchema, parseJson("geo", files.geo, issues), issues);
  check("bounds", BoundsSchema, parseJson("bounds", files.bounds, issues), issues);
  const site = check("site", SiteSchema, parseJson("site", files.site, issues), issues);
  const vars = check("vars", VarsSchema, files.vars, issues);
  let palette: string[] | undefined;
  if (vars)
    try {
      palette = parsePalette(vars.PALETTE);
    } catch (e) {
      issues.push({ level: "error", where: "vars.PALETTE", message: (e as Error).message });
    }
  if (data) checkData(data, issues, now.getFullYear(), palette);
  if (site) checkSite(site, issues, palette, data);
  if (files.audit !== undefined) {
    const audit = check("audit", AuditSchema, parseJson("audit", files.audit, issues), issues);
    if (audit && data) {
      const people = new Set(data.people.map((p) => p[0]));
      const ids = Object.keys(audit.people);
      const unknown = ids.filter((id) => !people.has(id)).length;
      if (unknown) issues.push({ level: "warning", where: "audit.people", message: `${unknown} of ${ids.length} audited people are not in data: they will not show` });
      for (const [id, p] of Object.entries(audit.people))
        // the score is rounded half up to one decimal; the parts are not
        if (p.score > p.document + p.consistency + p.link + 0.05 + 1e-9)
          issues.push({ level: "error", where: `audit.people.${id}`, message: "score is above the sum of its parts" });
    }
  }
  if (files.scans !== undefined) {
    const scans = check("scans", ScansSchema, parseJson("scans", files.scans, issues), issues);
    if (scans && data) checkScans(scans, data, issues);
  }
  return issues;
}

function checkScans({ scans }: ScansJson, d: DataJson, issues: Issue[]) {
  const people = new Map(d.people.map((p) => [p[0], p]));
  const seen = new Set<string>();
  scans.forEach((s, i) => {
    const w = `scans[${i}] ${s.id}`;
    const err = (message: string) => issues.push({ level: "error", where: w, message });
    if (!s.todo && (!s.src || (!s.u && !s.at))) issues.push({ level: "warning", where: w, message: "no source: give src with u or at, or say in todo what is missing" });
    if (seen.has(s.id)) err("duplicate id");
    seen.add(s.id);
    if (Object.keys(s.people).length === 0) err("names nobody: it would never show");
    for (const [id, marks] of Object.entries(s.people)) {
      const p = people.get(id);
      if (!p) issues.push({ level: "warning", where: w, message: `person ${id} is not in data: it will not show for them` });
      // Even behind the sign-in: papers of the living stay out unless the owner accepts this error.
      else if (p[3]) err(`person ${id} is marked living`);
      for (const { p: page, b } of marks) {
        if (page >= s.pages.length) err(`person ${id} is marked on page ${page}; there are ${s.pages.length}`);
        if (b[0] + b[2] > 1.0001 || b[1] + b[3] > 1.0001) err(`the box of person ${id} leaves the image`);
      }
    }
  });
}

function checkData(d: DataJson, issues: Issue[], thisYear: number, palette?: string[]) {
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });
  const P = d.people;
  const n = P.length;
  const who = (i: number) => `people[${i}] ${P[i][0]}`;
  const inRange = (i: number, len: number) => i >= -1 && i < len;

  if (d.root >= n) err("data.root", `root ${d.root} is not a person (there are ${n})`);
  else if (P[d.root][10] !== "") err("data.root", "the root person's path must be empty");

  const ids = new Map<string, number>();
  P.forEach((p, i) => {
    if (ids.has(p[0])) err(who(i), `duplicate id, also people[${ids.get(p[0])}]`);
    ids.set(p[0], i);
  });

  for (const [id, url] of Object.entries(d.photos ?? {})) {
    const i = ids.get(id);
    if (i === undefined) warn(`data.photos.${id}`, "no person with this id: the photo will not show");
    else if (P[i][3]) warn(`data.photos.${id}`, "this person is marked living: the photo will be public");
    if (url.length > 60_000) warn(`data.photos.${id}`, `photo is ${Math.round(url.length / 1024)} KB inline; keep portraits small (about 150x183 px)`);
  }

  const yearOf = (p: (typeof P)[number], codes: string[]) => {
    for (const c of codes) for (const e of p[13]) if (e[0] === c && e[1]) return e[1];
    return 0;
  };
  const born = (i: number) => yearOf(P[i], ["B", "C"]) || P[i][7];
  const recorded = (i: number) => !!yearOf(P[i], ["B", "C"]);
  /** Follow a path (F = father, M = mother) from the root; -1 when a link is missing. */
  const follow = (path: string) => {
    let at = d.root;
    for (const step of path) {
      if (at < 0 || at >= n) return -1;
      at = step === "F" ? P[at][5] : P[at][6];
    }
    return at;
  };
  /** Paths each parent may have: one of their children's, plus one step. */
  const childPaths = new Map<number, Set<string>>();
  for (const p of P)
    for (const [parent, step] of [[p[5], "F"], [p[6], "M"]] as const)
      childPaths.set(parent, (childPaths.get(parent) ?? new Set()).add(p[10] + step));
  const died = (i: number) => yearOf(P[i], ["D", "U"]);

  P.forEach((p, i) => {
    const [, , sex, living, gen, f, m, , , region, path, , spouse, events] = p;
    // Parents.
    for (const [parent, side, wantSex] of [[f, "F", "M"], [m, "M", "F"]] as const) {
      if (parent === -1) continue;
      if (!inRange(parent, n)) {
        err(who(i), `${side === "F" ? "father" : "mother"} ${parent} is missing: there is no such person`);
        continue;
      }
      if (parent === i) {
        err(who(i), "is their own parent");
        continue;
      }
      const pp = P[parent];
      if (pp[2] && pp[2] !== wantSex) warn(who(i), `${side === "F" ? "father" : "mother"} ${pp[0]} is recorded as ${pp[2]}`);
      const cb = born(i);
      const pb = born(parent);
      // Certain only when both years come from a birth or baptism record, not an estimate.
      const sure = recorded(i) && recorded(parent);
      if (cb && pb) {
        const age = cb - pb;
        if (age <= 0) (sure ? err : warn)(who(i), `born ${cb}, but ${side === "F" ? "father" : "mother"} ${pp[0]} was born ${pb}${sure ? "" : " (estimated)"}`);
        else if (age < MIN_PARENT_AGE) warn(who(i), `${side === "F" ? "father" : "mother"} ${pp[0]} was ${age} at the birth`);
        else if (age > (side === "M" ? MAX_MOTHER_AGE : MAX_FATHER_AGE)) warn(who(i), `${side === "F" ? "father" : "mother"} ${pp[0]} was ${age} at the birth`);
      }
      const pd = died(parent);
      if (cb && pd) {
        const sure = recorded(i);
        if (side === "M" && pd < cb) (sure ? err : warn)(who(i), `born ${cb}, after mother ${pp[0]} died (${pd})`);
        if (side === "F" && pd < cb - 1) (sure ? err : warn)(who(i), `born ${cb}, more than a year after father ${pp[0]} died (${pd})`);
      }
    }
    // Pedigree collapse: an ancestor reached along several lines keeps one path; it must still lead to them.
    // The tree needs every path to extend a child's path. The Worker corrects the ones that do not (src/lib/paths.ts),
    // but it has to choose the line, and with it the relation label: warn.
    if (!spouse && i !== d.root && d.root < n) {
      if (follow(path) !== i) warn(who(i), `path "${path}" from the root no longer leads here (a parent link removed?)`);
      else if (!childPaths.get(i)?.has(path)) warn(who(i), `path "${path}" does not extend the path of any of their children`);
    }
    if (!spouse && gen !== path.length + 1) warn(who(i), `generation ${gen}, but the path says ${path.length + 1}`);
    if (!inRange(region, palette?.length ?? Infinity)) err(who(i), `region ${region} has no colour in PALETTE`);
    // Dates.
    const b = born(i);
    const dd = died(i);
    if (living && dd) err(who(i), "marked living but has a death or burial");
    if (b && dd && dd < b) (recorded(i) ? err : warn)(who(i), `died ${dd} before being born ${b}${recorded(i) ? "" : " (estimated)"}`);
    if (b && dd && dd - b > MAX_AGE) warn(who(i), `lived ${dd - b} years`);
    events.forEach(([code, y, place, , , rel], k) => {
      const w = `${who(i)}.events[${k}] ${code}`;
      if (y && y > thisYear) err(w, `year ${y} is in the future`);
      if (y && y < 1000) err(w, `year ${y} is not a plausible year`);
      if (y && b && code !== "B" && code !== "C" && y < b) warn(w, `in ${y}, before the birth (${b})`);
      if (y && dd && code !== "U" && code !== "D" && y > dd + 1) warn(w, `in ${y}, after the death (${dd})`);
      if (!inRange(place, d.places.length)) err(w, `place ${place} does not exist`);
      if (typeof rel === "number" && !inRange(rel, n)) err(w, `related person ${rel} does not exist`);
    });
  });

  d.docs.forEach(([t, , a, c, , people], i) => {
    const w = `docs[${i}] "${t.slice(0, 40)}"`;
    if (a >= d.arch.length) err(w, `archive ${a} does not exist`);
    if (!inRange(c, d.coll.length)) err(w, `collection ${c} does not exist`);
    for (const p of people) if (p >= n) err(w, `attached to person ${p}, who does not exist`);
  });
  d.places.forEach(([s, , , r], i) => {
    if (!inRange(r, palette?.length ?? Infinity)) err(`places[${i}] ${s}`, `region ${r} has no colour in PALETTE`);
  });
  d.pts.forEach(([, place, , person], i) => {
    if (place >= d.places.length) err(`pts[${i}]`, `place ${place} does not exist`);
    if (person >= n) err(`pts[${i}]`, `person ${person} does not exist`);
  });
  d.cross.forEach(([person, from, to, y], i) => {
    if (person >= n) err(`cross[${i}]`, `person ${person} does not exist`);
    for (const p of [from, to]) if (p >= d.places.length) err(`cross[${i}]`, `place ${p} does not exist`);
    if (y > thisYear) err(`cross[${i}]`, `year ${y} is in the future`);
  });
}

function checkSite(s: SiteJson, issues: Issue[], palette?: string[], data?: DataJson) {
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });
  for (const lang of ["pt", "en"] as const) {
    const t = s.text[lang];
    if (palette && t.regions.length !== palette.length)
      err(`site.text.${lang}.regions`, `${t.regions.length} regions but ${palette.length} colours in PALETTE`);
    if (t.regionsXp && t.regionsXp.length !== t.regions.length) err(`site.text.${lang}.regionsXp`, "must have as many entries as regions");
    for (const [label] of s.map.labels)
      if (label.startsWith("@") && !(label.slice(1) in t.labels)) err(`site.map.labels`, `"${label}" has no text in site.text.${lang}.labels`);
  }
  const ids = new Set(s.eras.map((e) => e.id));
  if (ids.size !== s.eras.length) err("site.eras", "era ids must be unique");
  if (s.eras.length && !ids.has(s.defaultEra)) err("site.defaultEra", `"${s.defaultEra}" is not an era id`);
  s.eras.forEach((e, i) => {
    try {
      new RegExp(e.re);
    } catch {
      err(`site.eras[${i}] ${e.id}`, `pattern ${e.re} is not a valid regular expression`);
    }
    if (e.a > e.b) err(`site.eras[${i}] ${e.id}`, `starts ${e.a}, after it ends ${e.b}`);
    if (palette && e.o >= palette.length) err(`site.eras[${i}] ${e.id}`, `region ${e.o} has no colour in PALETTE`);
  });
  s.placeNamesPt.forEach(([p, f], i) => {
    try {
      new RegExp(p, f);
    } catch {
      err(`site.placeNamesPt[${i}]`, `pattern ${p} is not a valid regular expression`);
    }
  });
  if (data) {
    const people = new Set(data.people.map((p) => p[0]));
    for (const key of ["notable", "slv"] as const)
      for (const id of Object.keys(s[key])) if (!people.has(id)) warn(`site.${key}.${id}`, "no person with this id in data: the note will not show");
  }
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.level === "error");
