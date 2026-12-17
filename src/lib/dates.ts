import type { LifeEvent, Person } from "./data.ts";

const MONTHS_PT: Record<string, string> = {
  january: "janeiro", february: "fevereiro", march: "março", april: "abril", may: "maio", june: "junho",
  july: "julho", august: "agosto", september: "setembro", october: "outubro", november: "novembro", december: "dezembro",
  jan: "jan.", feb: "fev.", mar: "mar.", apr: "abr.", jun: "jun.", jul: "jul.", aug: "ago.", sep: "set.",
  sept: "set.", oct: "out.", nov: "nov.", dec: "dez.",
};

/** A FamilySearch-style date ("12 March 1850", "abt 1790", "from 1810 to 1820") in Portuguese, as the page shows it. */
export function datePt(date: string): string {
  if (!date) return date;
  const m = (w: string) => MONTHS_PT[w.toLowerCase()];
  return date
    .replace(/\b(\d{1,2}) ([A-Za-z]+)\.? (\d{3,4})\b/g, (all, d, mon, y) => (m(mon) ? `${d} de ${m(mon).replace(".", "")} de ${y}` : all))
    .replace(/\b([A-Za-z]+) (\d{4})\b/g, (all, mon, y) => (m(mon) ? `${m(mon).replace(".", "")} de ${y}` : all))
    .replace(/\bfrom (.+?) to (.+)$/i, "de $1 a $2")
    .replace(/\bbetween (.+?) and (.+)$/i, "entre $1 e $2")
    .replace(/\b(about|abt|ABT|Abt)\b\.?/g, "c.")
    .replace(/\b(before|BEF|Bef|bef)\b\.?/g, "antes de")
    .replace(/\b(after|AFT|Aft)\b\.?/g, "depois de");
}

/** Year of the first event of the given codes, in the order given. */
export function firstYear(p: Pick<Person, "e">, codes: string[]): number | null {
  for (const c of codes) for (const e of p.e) if (e.c === c && e.y) return e.y;
  return null;
}

/** "1850–1910", "c. 1790–?", or null when nothing is known (the page then says "dates unknown"). Living people: null. */
export function lifeSpan(p: Pick<Person, "e" | "by" | "L">): string | null {
  if (p.L) return null;
  const born = firstYear(p, ["B", "C"]);
  const died = firstYear(p, ["D", "U"]);
  if (!born && !died) return null;
  return `${born || (p.by ? "c. " + p.by : "?")}–${died || "?"}`;
}

/** Birth (or baptism) year and place name, falling back to the estimated birth year. */
export function birthOf(p: Pick<Person, "e" | "by">, placeName: (i: number) => string): { y: number | null; s: string } {
  for (const c of ["B", "C"])
    for (const e of p.e as LifeEvent[]) if (e.c === c) return { y: e.y || p.by || null, s: e.p != null ? placeName(e.p) : e.pl || "" };
  return { y: p.by || null, s: "" };
}
