import type { Family, Person } from "./data.ts";

/** Generation of an ancestor from its path (root = 1, parents = 2, ...). */
export const generationOf = (path: string) => path.length + 1;

const ordinalEn = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] || "th"}`;

export interface RelLabels {
  root: string;
  wife: string;
  pat: string;
  mat: string;
}

/** "Bisavó (lado materno)", "3rd great-grandfather (father's side)": what the page calls an ancestor. */
export function relationLabel(p: Pick<Person, "id" | "spouseOf" | "path" | "s">, root: string, lang: "pt" | "en", rel: RelLabels): string {
  if (p.id === root) return rel.root;
  if (p.spouseOf) return rel.wife;
  const t = (p.path || "").length;
  const female = p.s === "F";
  let s: string;
  if (lang === "pt")
    s =
      t <= 5
        ? (female ? ["Mãe", "Avó", "Bisavó", "Trisavó", "Tetravó"] : ["Pai", "Avô", "Bisavô", "Trisavô", "Tetravô"])[t - 1]
        : female
          ? `${t - 1}ª avó`
          : `${t - 1}º avô`;
  else {
    const w = female ? "mother" : "father";
    s = t === 1 ? (female ? "Mother" : "Father") : t === 2 ? "Grand" + w : t === 3 ? "Great-grand" + w : `${ordinalEn(t - 2)} great-grand${w}`;
  }
  if (t > 1) s += p.path[0] === "F" ? rel.pat : rel.mat;
  return s;
}

/** Ancestors found per generation, and how many a full tree would have (2^(g-1)). */
export function generationCounts(people: Pick<Person, "path" | "spouseOf">[]): { gen: number; found: number; slots: number }[] {
  const found = new Map<number, number>();
  for (const p of people) {
    if (p.spouseOf) continue;
    const g = generationOf(p.path);
    found.set(g, (found.get(g) ?? 0) + 1);
  }
  return [...found.keys()].sort((a, b) => a - b).map((gen) => ({ gen, found: found.get(gen)!, slots: 2 ** (gen - 1) }));
}

/**
 * Pedigree slots filled per generation, walking father/mother links from the root.
 * Unlike generationCounts, an ancestor reached by two lines (pedigree collapse) fills two slots,
 * which is what the generations panel shows as "found/total".
 */
export function slotCounts(f: Pick<Family, "root" | "people">): { gen: number; found: number; slots: number }[] {
  const found: number[] = [];
  const walk = (id: string | null, gen: number, seen: Set<string>) => {
    const p = id ? f.people[id] : undefined;
    if (!p || seen.has(p.id)) return;
    found[gen] = (found[gen] ?? 0) + 1;
    const next = new Set(seen).add(p.id);
    walk(p.f, gen + 1, next);
    walk(p.m, gen + 1, next);
  };
  walk(f.root, 1, new Set());
  return found.flatMap((n, gen) => (n ? [{ gen, found: n, slots: 2 ** (gen - 1) }] : []));
}

/** Every line from the root down to an ancestor, as ids (both ends included). More than one means pedigree collapse. */
export function linesTo(f: Pick<Family, "root" | "people">, target: string): string[][] {
  const lines: string[][] = [];
  const walk = (id: string | null, line: string[]) => {
    const p = id ? f.people[id] : undefined;
    if (!p || line.includes(p.id)) return;
    const next = [...line, p.id];
    if (p.id === target) lines.push(next);
    walk(p.f, next);
    walk(p.m, next);
  };
  walk(f.root, []);
  return lines;
}
