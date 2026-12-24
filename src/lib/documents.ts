/** Who has no document yet: the rule behind the "no document" marks (src/page/scripts/undocumented.js). */
import type { Family } from "./data.ts";

/** Ids of people no document names. Living people are left out: their papers are never listed. */
export function undocumented(f: Family): string[] {
  return Object.values(f.people).filter((p) => !p.L && p.dx.length === 0).map((p) => p.id);
}
