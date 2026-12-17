import { readFileSync } from "node:fs";
import { join } from "node:path";

const INCLUDE = /\{\{include:([\w./-]+)\}\}/g;

/**
 * Inline every {{include:path}} of src/page/template.html, verbatim.
 * Nothing is minified or transformed: the page must stay identical to the live one.
 * Runtime slots ({{slot:name}}) are left for the Worker.
 */
export function assembleTemplate(pageDir: string): string {
  const template = readFileSync(join(pageDir, "template.html"), "utf8");
  const out = template.replace(INCLUDE, (_, file: string) => {
    if (file.includes("..")) throw new Error(`include outside the page folder: ${file}`);
    const text = readFileSync(join(pageDir, file), "utf8");
    if (/<\/(script|style)/i.test(text)) throw new Error(`${file} contains a closing </script> or </style>`);
    return text;
  });
  return out;
}
