/**
 * Every person stores one `path` from the root (F = father, M = mother). The tree draws a parent only when
 * the parent's path is a child's path plus one step, so a path that disagrees with its neighbours (a parent
 * link removed, or two lines mixed after a cousin marriage) hides that person and everybody above them.
 */
import type { PersonRow, RawData } from "./data.ts";

const GEN = 4, PATH = 10;
const SIDES = [["F", 5], ["M", 6]] as const;

/**
 * The path of everybody reachable from the root, by index. Paths the tree can already draw are kept, so
 * healthy data comes back as it is; the others get the shortest line from somebody who has one.
 */
export function consistentPaths(people: PersonRow[], root: number): Map<number, string> {
  const paths = new Map<number, string>();
  if (!people[root]) return paths;
  paths.set(root, "");
  // A Map visits what is added while it is being walked: this follows the stored paths up from the root.
  for (const [i, path] of paths)
    for (const [step, k] of SIDES) {
      const parent = people[i][k];
      if (people[parent] && !paths.has(parent) && people[parent][PATH] === path + step) paths.set(parent, path + step);
    }
  // Then everybody left, one generation at a time.
  const byGen: number[][] = [];
  for (const [i, path] of paths) (byGen[path.length] ??= []).push(i);
  for (let g = 0; g < byGen.length; g++)
    for (const i of byGen[g] ?? [])
      for (const [step, k] of SIDES) {
        const parent = people[i][k];
        if (!people[parent] || paths.has(parent)) continue;
        paths.set(parent, paths.get(i)! + step);
        (byGen[g + 1] ??= []).push(parent);
      }
  return paths;
}

/** Correct the paths, and the generations that follow from them, in place. Returns how many people changed. */
export function repairPaths(data: Pick<RawData, "people" | "root">): number {
  let changed = 0;
  for (const [i, path] of consistentPaths(data.people, data.root)) {
    const p = data.people[i];
    if (p[PATH] === path) continue;
    p[PATH] = path;
    p[GEN] = path.length + 1;
    changed++;
  }
  return changed;
}
