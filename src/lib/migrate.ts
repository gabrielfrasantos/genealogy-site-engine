/**
 * Data written for an older page had 14 fields per person; the engine reads a 15th,
 * `sharedSources` (source count on the shared FamilySearch tree, null when the line was researched here).
 * Current data is returned byte for byte.
 */
export function migrateData(text: string): string {
  const d = JSON.parse(text) as { people: unknown[][] };
  const lens = new Set(d.people.map((p) => p.length));
  if (lens.size === 1 && lens.has(15)) return text;
  if (lens.size !== 1 || !lens.has(14)) throw new Error(`unexpected people row lengths: ${[...lens].join(", ")}`);
  d.people = d.people.map((p) => [...p, null]);
  return JSON.stringify(d);
}
