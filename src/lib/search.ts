import type { Family } from "./data.ts";

/** Lower case, accents removed: "São João" → "sao joao". */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** One searchable string per document: title, archive (and its Portuguese name), collection, people and their places. */
export function buildIndex(f: Family, archPt: Record<string, string>, placePt: (s: string) => string): string[] {
  const placesOf = (id: string) =>
    f.people[id] ? f.people[id].e.map((e) => (e.p != null ? f.places[e.p].n + " " + placePt(f.places[e.p].n) : e.pl || "")).join(" ") : "";
  return f.docs.map((d) =>
    fold([d.t, d.a, archPt[d.a] || "", d.c || "", d.p.map((id) => (f.people[id] ? f.people[id].n + " " + placesOf(id) : "")).join(" ")].join(" ")),
  );
}

export interface DocFilter {
  q?: string;
  kind?: string | null;
  arch?: string;
}

/** Indexes of the documents that match, every word of the query included, nearest generations first. */
export function searchDocs(f: Family, index: string[], filter: DocFilter): number[] {
  const words = filter.q ? fold(filter.q).split(/\s+/).filter(Boolean) : [];
  const hits: number[] = [];
  f.docs.forEach((d, i) => {
    if (filter.kind && d.k !== filter.kind) return;
    if (filter.arch && d.a !== filter.arch) return;
    if (words.some((w) => !index[i].includes(w))) return;
    hits.push(i);
  });
  const nearest = (i: number) => Math.min(...f.docs[i].p.map((id) => (f.people[id] ? f.people[id].g : 99)));
  return hits.sort((a, b) => nearest(a) - nearest(b) || a - b);
}
