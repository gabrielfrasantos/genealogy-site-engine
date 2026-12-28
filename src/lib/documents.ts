/** Who has no document yet, or only weak ones: the rules behind the marks of src/page/scripts/undocumented.js. */
import type { Family } from "./data.ts";

/** Ids of people no document names. Living people are left out: their papers are never listed. */
export function undocumented(f: Family): string[] {
  return Object.values(f.people).filter((p) => !p.L && p.dx.length === 0).map((p) => p.id);
}

/** Ids of deceased people whose documents are all weak sources. One good source is enough to leave the list. */
export function weaklyDocumented(f: Family): string[] {
  return Object.values(f.people).filter((p) => !p.L && p.dx.length > 0 && p.dx.every((i) => f.docs[i].w)).map((p) => p.id);
}
