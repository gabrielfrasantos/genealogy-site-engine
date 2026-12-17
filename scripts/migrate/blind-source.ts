/**
 * One-off migration (phase 3): turn the live `genealogia` page parts into
 *   - a blind page template under src/page/ (no family data), and
 *   - that site's values under _source/<site>/kv/ and _source/<site>/vars.json (git-ignored).
 *
 * Every site-specific literal is found through the AST, by structure, so this file holds no names.
 * The root person's display names come from the command line:
 *
 *   node scripts/migrate/blind-source.ts --root-name <first> --root-full "<first last>" [--write-template]
 *
 * Rendering the template with the extracted values must give the live page back:
 * scripts/verify-rebuild.ts checks that.
 */
import * as acorn from "acorn";
import * as walk from "acorn-walk";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import vm from "node:vm";

type Node = acorn.Node & Record<string, any>;
interface Edit {
  start: number;
  end: number;
  text: string;
}

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const SITE = arg("--site") ?? "genealogia";
const ROOT_NAME = arg("--root-name");
const ROOT_FULL = arg("--root-full");
if (!ROOT_NAME || !ROOT_FULL) throw new Error("--root-name and --root-full are required");
const PARTS = join("_source", SITE, "parts");
const OUT_KV = join("_source", SITE, "kv");
const WRITE_TEMPLATE = process.argv.includes("--write-template");

/** Keys of the app's PT/EN tables whose text differs between sites (found by diffing both live sites). */
export const SITE_TEXT_KEYS = [
  "docTitle", "lede", "inferred", "treeIntro", "fanDesc", "fanNote", "regions", "regionsD", "toRoot",
  "crumbsAria", "docIntro", "searchPh", "srcNote", "foot2", "foot3", "rel", "labels",
] as const;

/** Old part file → template file. */
export const FILES: Record<string, string> = {
  "css/style.css": "styles/base.css",
  "css/xp-css.css": "styles/explorer.css",
  "css/gx-css.css": "styles/generations.css",
  "css/xpPatch2.css": "styles/explorer-patch.css",
  "css/style-2.css": "styles/enslaved.css",
  "js/script.js": "scripts/heat-fix.js",
  "js/script-2.js": "scripts/app.js",
  "js/xp-js.js": "scripts/explorer.js",
  "js/script-3.js": "scripts/notable.js",
  "js/gx-js.js": "scripts/generations.js",
  "js/script-4.js": "scripts/enslaved.js",
};

const parse = (src: string) => acorn.parse(src, { ecmaVersion: "latest" }) as unknown as Node;
const keyOf = (p: Node) => p.key && (p.key.name ?? p.key.value);
const evaluate = (src: string, ctx: Record<string, unknown> = {}) => vm.runInNewContext(`(${src})`, ctx);
const fail = (msg: string): never => {
  throw new Error(msg);
};

function applyEdits(src: string, edits: Edit[]): string {
  edits.sort((a, b) => a.start - b.start);
  for (let i = 1; i < edits.length; i++)
    if (edits[i].start < edits[i - 1].end) fail(`overlapping edits at ${edits[i].start}`);
  let out = src;
  for (const e of [...edits].reverse()) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** Insert code after the directives ("use strict") of the outermost function. */
function prelude(ast: Node, code: string): Edit {
  let fn: Node | undefined;
  walk.simple(ast, {
    FunctionExpression(n: Node) {
      if (!fn || n.start < fn.start) fn = n;
    },
  });
  if (!fn) fail("no wrapping function");
  const body = fn!.body.body as Node[];
  const directives = body.filter((s) => s.directive);
  const at = directives.length ? directives[directives.length - 1].end : fn!.body.start + 1;
  return { start: at, end: at, text: code };
}

const inside = (n: Node, edits: Edit[]) => edits.some((e) => n.start >= e.start && n.end <= e.end);

/** Replace the root person's names in string literals and template quasis. */
function nameEdits(src: string, ast: Node, skip: Edit[]): Edit[] {
  const edits: Edit[] = [];
  const re = new RegExp(`\\b(${escapeRe(ROOT_FULL!)}|${escapeRe(ROOT_NAME!)})\\b`, "g");
  const expr = (m: string) => (m === ROOT_FULL ? "SX.root.fullName" : "SX.root.name");
  walk.full(ast, (n: Node) => {
    if (inside(n, skip)) return;
    if (n.type === "Literal" && typeof n.value === "string" && re.test(n.raw)) {
      re.lastIndex = 0;
      const q = n.raw[0];
      const body = n.raw.slice(1, -1).replace(re, (m: string) => `${q}+${expr(m)}+${q}`);
      edits.push({ start: n.start, end: n.end, text: `(${q}${body}${q})`.replace(new RegExp(`\\+${q}${q}\\)$`), ")").replace(new RegExp(`^\\(${q}${q}\\+`), "(") });
    } else if (n.type === "TemplateElement" && re.test(n.value.raw)) {
      re.lastIndex = 0;
      edits.push({ start: n.start, end: n.end, text: n.value.raw.replace(re, (m: string) => `\${${expr(m)}}`) });
    }
    re.lastIndex = 0;
  });
  return edits;
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Turn a site value into a name-free template: names become {rootFull} / {root}. */
function placeholders<T>(v: T): T {
  return JSON.parse(
    JSON.stringify(v)
      .replace(new RegExp(`\\b${escapeRe(ROOT_FULL!)}\\b`, "g"), "{rootFull}")
      .replace(new RegExp(`\\b${escapeRe(ROOT_NAME!)}\\b`, "g"), "{root}"),
  );
}

const read = (f: string) => readFileSync(join(PARTS, f), "utf8");
const has = (f: string) => existsSync(join(PARTS, f));
/** A region palette: hex colours starting with the CSS --r0, --r1, ... (older pages add colours only in JS). */
const isHexList = (n: Node, palette: string[]) =>
  n.type === "ArrayExpression" &&
  n.elements.length >= palette.length &&
  n.elements.every((e: Node) => e?.type === "Literal" && /^#[0-9a-f]{6}$/i.test(String(e.value))) &&
  palette.every((c, i) => String(n.elements[i].value).toLowerCase() === c);

// ---------------------------------------------------------------------------------------------
const site: Record<string, any> = { text: { pt: {}, en: {} }, map: {}, eras: [], defaultEra: "", notable: {}, slv: {} };
const out: Record<string, string> = {};

// Palette: the region colours, as the CSS declares them (--r0, --r1, ...).
const baseCss = read("css/style.css");
const cssPalette = [...baseCss.matchAll(/--r(\d):(#[0-9a-fA-F]{6})/g)].map((m) => m[2].toLowerCase());
if (cssPalette.length < 2) fail("palette not found in CSS");
let palette = cssPalette;

// ---- app.js ----------------------------------------------------------------------------------
{
  const src = read("js/script-2.js");
  const ast = parse(src);
  const edits: Edit[] = [];
  edits.push(
    prelude(ast, 'const SX=JSON.parse(document.getElementById("site").textContent),SF=(s,a)=>s.replace(/\\{(\\d+)\\}/g,(m,i)=>a[i]);'),
  );

  // PT/EN tables.
  let tables = 0;
  walk.simple(ast, {
    ObjectExpression(n: Node) {
      const keys = n.properties.map(keyOf);
      if (keys.length !== 2 || !keys.includes("pt") || !keys.includes("en")) return;
      const first = n.properties[0].value as Node;
      if (first.type !== "ObjectExpression" || !first.properties.some((p: Node) => keyOf(p) === "docTitle")) return;
      tables++;
      for (const langProp of n.properties as Node[]) {
        const lang = keyOf(langProp) as "pt" | "en";
        for (const p of langProp.value.properties as Node[]) {
          const k = keyOf(p);
          const v = p.value as Node;
          const ref = `SX.text.${lang}.${k}`;
          if (k === "hist") {
            const mun = v.properties.find((q: Node) => keyOf(q) === "mun") ?? fail("hist.mun missing");
            site.text[lang].histMun = mun.value.value;
            edits.push({ start: mun.value.start, end: mun.value.end, text: `SX.text.${lang}.histMun` });
            continue;
          }
          if (!SITE_TEXT_KEYS.includes(k)) continue;
          if (v.type === "Literal") {
            site.text[lang][k] = v.value;
            edits.push({ start: v.start, end: v.end, text: ref });
          } else if (v.type === "ArrowFunctionExpression" && v.body.type === "TemplateLiteral") {
            const params = v.params.map((x: Node) => x.name);
            let tpl = "";
            v.body.quasis.forEach((q: Node, i: number) => {
              tpl += q.value.cooked;
              const ex = v.body.expressions[i];
              if (!ex) return;
              if (ex.type !== "Identifier" || !params.includes(ex.name)) fail(`${lang}.${k}: only plain parameters can be templated`);
              tpl += `{${params.indexOf(ex.name)}}`;
            });
            site.text[lang][k] = tpl;
            edits.push({ start: v.start, end: v.end, text: `(...a)=>SF(${ref},a)` });
          } else if (v.type === "ArrayExpression" || v.type === "ObjectExpression") {
            site.text[lang][k] = evaluate(src.slice(v.start, v.end));
            edits.push({ start: v.start, end: v.end, text: ref });
          } else fail(`${lang}.${k}: unsupported ${v.type}`);
        }
      }
    },
  });
  if (tables !== 1) fail(`expected one PT/EN table, found ${tables}`);

  let found = { palette: 0, hide: 0, states: 0, bounds: 0, labels: 0, eras: 0, defaultEra: 0 };
  walk.full(ast, (n: Node) => {
    // Region colours.
    if (isHexList(n, cssPalette)) {
      palette = n.elements.map((e: Node) => String(e.value).toLowerCase());
      edits.push({ start: n.start, end: n.end, text: "SX.map.palette" });
      found.palette++;
    }
    // world-atlas countries replaced by local geometry: features.filter(e => "X" !== e.properties.name)
    if (
      n.type === "ArrowFunctionExpression" &&
      n.body.type === "BinaryExpression" &&
      n.body.operator === "!==" &&
      n.body.left.type === "Literal" &&
      src.slice(n.body.right.start, n.body.right.end).endsWith(".properties.name")
    ) {
      site.map.hideCountries = [n.body.left.value];
      const p = n.params[0].name;
      edits.push({ start: n.body.start, end: n.body.end, text: `!SX.map.hideCountries.includes(${p}.properties.name)` });
      found.hide++;
    }
    // Highlighted state borders: "SP"===e.properties.c||"MG"===...
    if (n.type === "LogicalExpression" && n.operator === "||") {
      const terms: Node[] = [];
      const flat = (x: Node): boolean =>
        x.type === "LogicalExpression" && x.operator === "||"
          ? flat(x.left) && flat(x.right)
          : x.type === "BinaryExpression" && x.operator === "===" && x.left.type === "Literal" && src.slice(x.right.start, x.right.end).endsWith(".properties.c")
            ? (terms.push(x), true)
            : false;
      if (flat(n) && terms.length > 1) {
        // The walk is post-order: an outer chain replaces the inner chains already recorded.
        const target = src.slice(terms[0].right.start, terms[0].right.end);
        for (let i = edits.length - 1; i >= 0; i--)
          if (edits[i].text.startsWith("SX.map.highlightStates") && edits[i].start >= n.start && edits[i].end <= n.end) {
            edits.splice(i, 1);
            found.states--;
          }
        site.map.highlightStates = terms.map((t) => t.left.value);
        edits.push({ start: n.start, end: n.end, text: `SX.map.highlightStates.includes(${target})` });
        found.states++;
      }
    }
    // Initial view: L.latLngBounds([[lat,lon],[lat,lon]])
    if (n.type === "CallExpression" && src.slice(n.callee.start, n.callee.end) === "L.latLngBounds" && n.arguments[0]?.type === "ArrayExpression") {
      site.map.bounds = evaluate(src.slice(n.arguments[0].start, n.arguments[0].end));
      edits.push({ start: n.arguments[0].start, end: n.arguments[0].end, text: "SX.map.bounds" });
      found.bounds++;
    }
    // Map labels: [[text|e.key, lat, lon, "class"], ...]
    if (
      n.type === "ArrayExpression" &&
      n.elements.length > 3 &&
      n.elements.every(
        (r: Node) =>
          r?.type === "ArrayExpression" && r.elements.length === 4 && r.elements[3].type === "Literal" && typeof r.elements[3].value === "string" &&
          [r.elements[1], r.elements[2]].every((x: Node) => x.type === "Literal" || (x.type === "UnaryExpression" && x.argument.type === "Literal")),
      ) &&
      n.elements.some((r: Node) => r.elements[0].type === "MemberExpression")
    ) {
      let obj = "";
      site.map.labels = n.elements.map((r: Node) => {
        const [t, a, o, c] = r.elements;
        let label: string;
        if (t.type === "MemberExpression") {
          obj = t.object.name;
          label = "@" + t.property.name;
        } else label = t.value;
        return [label, evaluate(src.slice(a.start, a.end)), evaluate(src.slice(o.start, o.end)), c.value];
      });
      edits.push({
        start: n.start,
        end: n.end,
        text: `SX.map.labels.map(([t,a,o,s])=>["@"===t[0]?${obj}[t.slice(1)]:t,a,o,s])`,
      });
      found.labels++;
    }
    // Eras: [{id, a, b, o, t, re, q, ...}, ...]
    if (
      n.type === "VariableDeclaration" &&
      n.declarations.some((d: Node) => d.init?.type === "ArrayExpression" && d.init.elements[0]?.type === "ObjectExpression" && ["id", "re", "q"].every((k) => d.init.elements[0].properties.map(keyOf).includes(k)))
    ) {
      const ctx: Record<string, unknown> = {};
      for (const d of n.declarations as Node[]) {
        const init = d.init as Node;
        if (init?.type === "ArrayExpression" && init.elements[0]?.type === "ObjectExpression" && init.elements[0].properties.map(keyOf).includes("re")) {
          const eras = evaluate(src.slice(init.start, init.end), ctx) as Record<string, any>[];
          site.eras = eras.map((e) => {
            if (!(e.re instanceof RegExp) && e.re?.constructor?.name !== "RegExp") fail("era.re is not a RegExp");
            if (e.re.flags) fail("era.re flags are not supported");
            return { ...e, re: e.re.source };
          });
          edits.push({ start: init.start, end: init.end, text: "SX.eras.map(x=>({...x,re:new RegExp(x.re)}))" });
          found.eras++;
          break;
        }
        // Earlier declarators (e.g. a base URL) may be used by the era list.
        if (init && ["Literal", "ObjectExpression", "ArrayExpression", "BinaryExpression"].includes(init.type))
          ctx[d.id.name] = evaluate(src.slice(init.start, init.end), ctx);
      }
    }
  });
  // Portuguese place names: function $(e){return "pt"===h&&e?e.replace(/x/g,"y")...:e}, a chain of .replace calls.
  walk.simple(ast, {
    ConditionalExpression(n: Node) {
      const chain: [string, string, string][] = [];
      let c: Node = n.consequent;
      while (c.type === "CallExpression" && c.callee.type === "MemberExpression" && c.callee.property.name === "replace" && c.arguments[0]?.regex) {
        chain.unshift([c.arguments[0].regex.pattern, c.arguments[0].regex.flags, c.arguments[1].value]);
        c = c.callee.object;
      }
      if (chain.length >= 2 && c.type === "Identifier") site.placeNamesPt = chain;
    },
  });
  if (!site.placeNamesPt) fail("app.js: Portuguese place-name list not found");
  // Default era: `let x = "<era id>"`.
  const eraIds = new Set(site.eras.map((e: any) => e.id));
  walk.simple(ast, {
    VariableDeclarator(d: Node) {
      if (d.init?.type === "Literal" && eraIds.has(d.init.value)) {
        site.defaultEra = d.init.value;
        edits.push({ start: d.init.start, end: d.init.end, text: "SX.defaultEra" });
        found.defaultEra++;
      }
    },
  });
  // Older pages draw every world-atlas country (no local geometry replaces any).
  if (found.hide === 0) {
    site.map.hideCountries = [];
    found.hide = 1;
  }
  for (const [k, v] of Object.entries(found)) if (v !== 1) fail(`app.js: expected one ${k}, found ${v}`);
  edits.push(...nameEdits(src, ast, edits));
  out["js/script-2.js"] = applyEdits(src, edits);
}

// ---- explorer.js (xp) and generations.js (gx) ------------------------------------------------
for (const file of ["js/xp-js.js", "js/gx-js.js"]) {
  if (!has(file)) continue;
  const src = read(file);
  const ast = parse(src);
  const edits: Edit[] = [prelude(ast, 'var SX=JSON.parse(document.getElementById("site").textContent);')];
  let pal = 0;
  walk.full(ast, (n: Node) => {
    if (isHexList(n, palette)) {
      edits.push({ start: n.start, end: n.end, text: "SX.map.palette" });
      pal++;
    }
    // xp: regions: [<site regions>..., "<not recorded>"]
    if (n.type === "Property" && keyOf(n) === "regions" && n.value.type === "ArrayExpression") {
      const els = n.value.elements as Node[];
      const lang = src.slice(0, n.start).lastIndexOf("en:{") > src.slice(0, n.start).lastIndexOf("pt:{") ? "en" : "pt";
      const siteRegions: string[] = site.text[lang].regions;
      const vals = els.map((e) => e.value);
      if (vals.length !== siteRegions.length + 1) fail(`${file}: ${lang} has ${vals.length - 1} regions, the app ${siteRegions.length}`);
      // The explorer may word the regions differently; keep its wording when it does.
      if (vals.slice(0, -1).some((v, i) => v !== siteRegions[i])) site.text[lang].regionsXp = vals.slice(0, -1);
      const last = els[els.length - 1];
      edits.push({
        start: n.value.start,
        end: n.value.end,
        text: `(SX.text.${lang}.regionsXp||SX.text.${lang}.regions).concat([${last.raw}])`,
      });
    }
    // xp: regions[e.o >= 0 ? e.o : 5] → the "not recorded" entry is the last one
    if (n.type === "MemberExpression" && n.computed && src.slice(n.object.start, n.object.end).endsWith(".regions") && n.property.type === "ConditionalExpression" && n.property.alternate.type === "Literal") {
      edits.push({ start: n.property.alternate.start, end: n.property.alternate.end, text: `${src.slice(n.object.start, n.object.end)}.length-1` });
    }
  });
  if (pal !== 1) fail(`${file}: expected one palette, found ${pal}`);
  edits.push(...nameEdits(src, ast, edits));
  out[file] = applyEdits(src, edits);
}

// ---- notable.js and enslaved.js: lookup tables keyed by FamilySearch ID ------------------------
for (const [file, varName, key] of [
  ["js/script-3.js", "NOTABLE", "notable"],
  ["js/script-4.js", "SLV", "slv"],
] as const) {
  if (!has(file)) continue;
  const src = read(file);
  const ast = parse(src);
  let edit: Edit | undefined;
  walk.simple(ast, {
    VariableDeclarator(d: Node) {
      if (d.id.name === varName && d.init?.type === "ObjectExpression") {
        site[key] = evaluate(src.slice(d.init.start, d.init.end));
        edit = { start: d.init.start, end: d.init.end, text: `JSON.parse(document.getElementById("site").textContent).${key}||{}` };
      }
    },
  });
  out[file] = applyEdits(src, [edit ?? fail(`${file}: ${varName} not found`)]);
}

for (const f of ["js/script.js", "css/style.css", "css/xp-css.css", "css/gx-css.css", "css/xpPatch2.css", "css/style-2.css"]) if (has(f)) out[f] = read(f);

// ---- template.html ---------------------------------------------------------------------------
const manifest = JSON.parse(read("manifest.json")) as { kind: string; id?: string; file: string }[];
const vars: Record<string, string> = { ROOT_NAME: ROOT_NAME!, ROOT_FULL_NAME: ROOT_FULL! };
let template = "";
for (const seg of manifest) {
  let text = read(seg.file);
  if (seg.kind === "json") {
    template += `{{slot:${seg.id}}}`;
    continue;
  }
  if (seg.kind !== "markup") {
    template += `{{include:${FILES[seg.file] ?? seg.file}}}`;
    continue;
  }
  text = text.replace(/<title>([^<]*)<\/title>/, (_, t) => {
    vars.SITE_TITLE = t;
    return "<title>{{slot:title}}</title>";
  });
  text = text.replace(/(<meta name="description" content=")([^"]*)(")/, (_, a, d, b) => {
    vars.SITE_DESCRIPTION = decodeAttr(d);
    return `${a}{{slot:description}}${b}`;
  });
  // Site colours and config go right after the last data block and before </head>.
  text = text.replace("</head>", '<style id="site-css">{{slot:siteCss}}</style></head>');
  if (seg.file === manifestNext(manifest, "bounds")) text = text.replace(/^<\/script>/, '</script><script type="application/json" id="site">{{slot:site}}</script>');
  text = text
    .replace(new RegExp(`\\b${escapeRe(ROOT_FULL!)}\\b`, "g"), "{{slot:rootFullName}}")
    .replace(new RegExp(`\\b${escapeRe(ROOT_NAME!)}\\b`, "g"), "{{slot:rootName}}");
  template += text;
}
function manifestNext(m: typeof manifest, id: string) {
  const i = m.findIndex((s) => s.id === id);
  return m[i + 1]?.file;
}
function decodeAttr(s: string) {
  return s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
if (WRITE_TEMPLATE && (!template.includes("{{slot:site}}") || !template.includes("{{slot:siteCss}}"))) fail("site slots not placed");
vars.PALETTE = JSON.stringify(palette);

// ---- write -----------------------------------------------------------------------------------
// Only the UI text names the root person; eras, notable and slv may contain the same first name for someone else.
const kvSite = { ...site, text: placeholders(site.text) };
mkdirSync(OUT_KV, { recursive: true });
writeFileSync(join(OUT_KV, "site.json"), JSON.stringify(kvSite, null, 1) + "\n");
for (const id of ["geo", "bounds"]) writeFileSync(join(OUT_KV, `${id}.json`), read(`data/${id}.json`));
writeFileSync(join(OUT_KV, "data.json"), migrateData(read("data/data.json")));

/**
 * Data written for an older page: people rows had 14 fields; the engine reads a 15th,
 * `ns` (source count on the shared FamilySearch tree, null when the line was researched here).
 * Current data is returned byte for byte.
 */
export function migrateData(text: string): string {
  const d = JSON.parse(text) as { people: unknown[][] };
  const lens = new Set(d.people.map((p) => p.length));
  if (lens.size === 1 && lens.has(15)) return text;
  if (lens.size !== 1 || !lens.has(14)) fail(`unexpected people row lengths: ${[...lens]}`);
  d.people = d.people.map((p) => [...p, null]);
  return JSON.stringify(d);
}
writeFileSync(join("_source", SITE, "vars.json"), JSON.stringify(vars, null, 2) + "\n");

if (WRITE_TEMPLATE) {
  // src/page has been edited by hand since (e.g. any number of regions in explorer.js): never overwrite it.
  if (existsSync("src/page/template.html") && !process.argv.includes("--force"))
    fail("src/page already exists and has moved on from this migration; pass --force only to start over");
  const write = (f: string, t: string) => {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, t);
  };
  write("src/page/template.html", template);
  for (const [from, to] of Object.entries(FILES)) write(join("src/page", to), out[from]);
}
console.log(`${SITE}: template + kv/{data,geo,bounds,site}.json + vars.json`);
