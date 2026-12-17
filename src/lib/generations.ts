import type { Person } from "./data.ts";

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
