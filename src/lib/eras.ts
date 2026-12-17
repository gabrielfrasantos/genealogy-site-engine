import type { Family } from "./data.ts";
import { birthOf } from "./dates.ts";
import { regionOfPlace } from "./places.ts";

export interface Era {
  id: string;
  /** first and last year */
  a: number;
  b: number;
  /** region index (colour) */
  o: number;
  t: string;
  /** regular expression over the birth place, without slashes */
  re: string;
  draft?: boolean;
}

export interface Flow {
  a: string;
  b: string;
  oa: number;
  ob: number;
  n: number;
}

/**
 * Who belongs to each era: people not living, born (or baptised) within its years,
 * in a place its pattern matches. Sorted by birth year, as the page lists them.
 */
export function eraMembers(f: Family, eras: Era[]): Record<string, string[]> {
  const place = (i: number) => f.places[i].s;
  const out: Record<string, string[]> = {};
  for (const era of eras) {
    const re = new RegExp(era.re);
    out[era.id] = Object.values(f.people)
      .filter((p) => {
        if (p.L) return false;
        const b = birthOf(p, place);
        return !!b.y && b.y >= era.a && b.y <= era.b && re.test(b.s);
      })
      .sort((x, y) => birthOf(x, place).y! - birthOf(y, place).y!)
      .map((p) => p.id);
  }
  return out;
}

/** Children of each person (by id), from father and mother links. */
export function childrenOf(f: Family): Record<string, string[]> {
  const kids: Record<string, string[]> = {};
  for (const p of Object.values(f.people))
    for (const parent of [p.f, p.m]) if (parent) (kids[parent] ??= []).push(p.id);
  return kids;
}

/** Moves within an era: parent born in region A, child born in region B, counted and sorted, most first. */
export function eraFlows(f: Family, members: string[], kids: Record<string, string[]>, toPt?: (s: string) => string): Flow[] {
  const place = (i: number) => f.places[i].s;
  const flows: Record<string, Flow> = {};
  for (const id of members)
    for (const kid of kids[id] ?? []) {
      const child = f.people[kid];
      if (!child) continue;
      const a = regionOfPlace(birthOf(f.people[id], place).s, toPt);
      const b = regionOfPlace(birthOf(child, place).s, toPt);
      if (!a || !b || a === b) continue;
      (flows[a + "|" + b] ??= { a, b, oa: f.people[id].o, ob: child.o, n: 0 }).n++;
    }
  return Object.values(flows).sort((x, y) => y.n - x.n);
}
