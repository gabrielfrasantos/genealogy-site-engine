/**
 * Blocks commits that contain real family data.
 *
 * Builds a deny-list from the people in _source/ and _sites/ (git-ignored, local only):
 * full names, "first last" short forms and FamilySearch IDs. Then scans the staged files.
 * Where neither exists (CI, a fresh clone) it says so and only applies the path rules.
 *
 *   node scripts/check-real-data.ts            # staged files (pre-commit)
 *   node scripts/check-real-data.ts --all      # every tracked file
 *
 * Names you do want in git (e.g. your own as the author) go one per line in .realdata-allow (git-ignored).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SOURCES = ["_source", "_sites"];
const FORBIDDEN_PATHS = [/^_source\//, /^_sites\//, /^baseline-live\//, /\.dev\.vars$/];

export const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

export function denyList(people: unknown[][]): Set<string> {
  const out = new Set<string>();
  for (const p of people) {
    const [id, name] = p;
    if (typeof id === "string" && /^[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(id)) out.add(id.toLowerCase());
    if (typeof name !== "string") continue;
    const words = normalize(name).split(" ").filter(Boolean);
    if (words.length < 2) continue; // a lone given name is too common to block
    out.add(words.join(" "));
    out.add(`${words[0]} ${words[words.length - 1]}`);
  }
  return out;
}

function loadDenyList(): Set<string> | null {
  // Real data lives in _source/<worker>/ (phase 1 extraction) and _sites/<site>/ (downloaded from KV).
  const files = SOURCES.filter(existsSync).flatMap((dir) =>
    readdirSync(dir).flatMap((site) =>
      [join(dir, site, "parts", "data", "data.json"), join(dir, site, "kv", "data.json"), join(dir, site, "data.json")].filter(existsSync),
    ),
  );
  if (files.length === 0) return null;
  const deny = new Set<string>();
  for (const f of files)
    for (const t of denyList((JSON.parse(readFileSync(f, "utf8")) as { people: unknown[][] }).people)) deny.add(t);
  if (existsSync(".realdata-allow"))
    for (const line of readFileSync(".realdata-allow", "utf8").split("\n")) deny.delete(normalize(line));
  return deny;
}

export function findHits(text: string, deny: Set<string>): string[] {
  const norm = normalize(text);
  const hits: string[] = [];
  for (const t of deny) {
    let i = norm.indexOf(t);
    while (i !== -1) {
      const before = norm[i - 1] ?? " ";
      const after = norm[i + t.length] ?? " ";
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
        hits.push(t);
        break;
      }
      i = norm.indexOf(t, i + 1);
    }
  }
  return hits;
}

function main() {
  const all = process.argv.includes("--all");
  const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 });
  const files = (all ? git("ls-files", "-z") : git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"))
    .split("\0")
    .filter(Boolean);
  const problems: string[] = [];
  for (const f of files) if (FORBIDDEN_PATHS.some((re) => re.test(f))) problems.push(`${f}: path must never be committed`);

  const deny = loadDenyList();
  if (!deny) console.warn("check-real-data: no real data (_source/, _sites/) here, only path rules were checked");
  else
    for (const f of files) {
      let text: string;
      try {
        text = all ? readFileSync(f, "utf8") : git("show", `:${f}`);
      } catch {
        continue; // deleted or unreadable
      }
      if (text.includes("\0")) continue; // binary
      const hits = findHits(text, deny);
      // Report how many, never which: the hook's output can end up in logs.
      if (hits.length) problems.push(`${f}: ${hits.length} real name(s)/ID(s) from the local real data (run with --show to list)`);
      if (hits.length && process.argv.includes("--show")) problems.push(...hits.map((h) => `    ${h}`));
    }
  if (problems.length) {
    console.error("Commit blocked: real family data.\n" + problems.join("\n"));
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
