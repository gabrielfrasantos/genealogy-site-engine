import { readFileSync } from "node:fs";
import { decode, type RawData } from "../../src/lib/data.ts";
import { fixtureVars } from "../../scripts/lib/wrangler-config.ts";

const read = (k: string) => readFileSync(`fixtures/demo-family/${k}.json`, "utf8");

export const files = () => ({ data: read("data"), geo: read("geo"), bounds: read("bounds"), site: read("site"), scans: read("scans"), vars: fixtureVars() });
export const raw = () => JSON.parse(read("data")) as RawData;
export const site = () => JSON.parse(read("site"));
export const family = () => decode(raw());
/** Fixture person by name (names are unique in the fixture). */
export const byName = (name: string) => Object.values(family().people).find((p) => p.n === name)!;
