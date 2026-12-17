import { resolve } from "node:path";
import type { Plugin } from "vite";
import { assembleTemplate } from "./assemble";

const ID = "virtual:page-template";
const RESOLVED = "\0" + ID;

/** `import template from "virtual:page-template"`: the assembled page with its runtime slots. */
export function pageTemplate(pageDir = "src/page"): Plugin {
  const dir = resolve(pageDir);
  return {
    name: "page-template",
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      this.addWatchFile(resolve(dir, "template.html"));
      return `export default ${JSON.stringify(assembleTemplate(dir))};`;
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(dir)) {
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
      }
    },
  };
}
