import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import { assembleTemplate } from "./assemble.ts";

const ID = "virtual:page-template";
const RESOLVED = "\0" + ID;

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)],
  );

/** `import template from "virtual:page-template"`: the assembled page with its runtime slots. */
export function pageTemplate(pageDir = "src/page"): Plugin {
  const dir = resolve(pageDir);
  return {
    name: "page-template",
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      for (const f of filesUnder(dir)) this.addWatchFile(f);
      return `export default ${JSON.stringify(assembleTemplate(dir))};`;
    },
    // The Worker runs in its own Vite environment: invalidate the template there when a page file changes.
    hotUpdate({ file }) {
      if (!file.startsWith(dir)) return;
      const mod = this.environment.moduleGraph.getModuleById(RESOLVED);
      if (!mod) return;
      this.environment.moduleGraph.invalidateModule(mod);
      return [mod];
    },
  };
}
