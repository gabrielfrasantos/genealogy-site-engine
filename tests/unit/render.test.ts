import { describe, expect, it } from "vitest";
import { compile, escapeAttr, jsonBlock, render, siteCss } from "../../src/worker/render.ts";
import { buildSite, fillNames, parsePalette } from "../../src/worker/site.ts";
import { files } from "./fixture.ts";

const vars = { SITE_TITLE: "T", SITE_DESCRIPTION: "D", ROOT_NAME: "Ana", ROOT_FULL_NAME: "Ana Lima", PALETTE: '["#000000","#ffffff"]' };
const content = { data: "{}", geo: "{}", bounds: "{}", site: JSON.stringify({ text: { pt: { toRoot: "Voltar para {root}" } }, map: {} }) };

describe("compile + render", () => {
  it("fills every slot and keeps the text between them", () => {
    const html = render(compile("<title>{{slot:title}}</title>|{{slot:rootName}}|{{slot:data}}"), content, vars);
    expect(html).toBe("<title>T</title>|Ana|{}");
  });

  it("escapes text and attributes", () => {
    const html = render(compile("<title>{{slot:title}}</title><meta content=\"{{slot:description}}\">"), content, {
      ...vars,
      SITE_TITLE: "A & B <i>",
      SITE_DESCRIPTION: 'say "hi" & <b>',
    });
    expect(html).toBe('<title>A &amp; B &lt;i&gt;</title><meta content="say &quot;hi&quot; &amp; &lt;b&gt;">');
    expect(escapeAttr('"')).toBe("&quot;");
  });

  it("refuses an unknown slot", () => {
    expect(() => render(compile("{{slot:nope}}"), content, vars)).toThrow(/unknown slot/);
  });

  it("puts the site config in with names filled in and < escaped", () => {
    const html = render(compile("{{slot:site}}"), { ...content, site: JSON.stringify({ text: { x: "</script>{root}" }, map: {} }) }, vars);
    expect(html).not.toContain("</script>");
    const site = JSON.parse(html);
    expect(site.text.x).toBe("</script>Ana");
    expect(site.root).toEqual({ name: "Ana", fullName: "Ana Lima" });
    expect(site.map.palette).toEqual(["#000000", "#ffffff"]);
  });
});

describe("jsonBlock", () => {
  it("keeps valid JSON as it is", () => expect(jsonBlock('{"a":[1,2]}')).toBe('{"a":[1,2]}'));
  it("cannot close the script tag", () => expect(jsonBlock('{"a":"</script><!--"}')).toBe('{"a":"<\\/script><\\!--"}'));
  it("refuses what is not JSON", () => expect(() => jsonBlock("{a:1}")).toThrow());
});

describe("site settings", () => {
  it("validates the palette", () => {
    expect(parsePalette('["#24539f"]')).toEqual(["#24539f"]);
    expect(() => parsePalette("[]")).toThrow();
    expect(() => parsePalette('["red"]')).toThrow();
    expect(() => parsePalette("nope")).toThrow(/not JSON/);
  });
  it("writes the region colours as CSS variables", () => expect(siteCss(["#000000", "#111111"])).toBe(":root{--r0:#000000;--r1:#111111}"));
  it("fills {rootFull} before {root}", () =>
    expect(fillNames({ a: ["{rootFull} / {root}"] }, { ROOT_NAME: "Ana", ROOT_FULL_NAME: "Ana Lima" })).toEqual({ a: ["Ana Lima / Ana"] }));
  it("names only the text, not the eras", () => {
    const s = buildSite({ text: { a: "{root}" }, eras: [{ t: "{root}" }], map: {} }, vars);
    expect(s.text.a).toBe("Ana");
    expect(s.eras[0].t).toBe("{root}");
  });
  it("renders the fixture", () => {
    const f = files();
    const html = render(compile("{{slot:site}}{{slot:siteCss}}"), f, f.vars as never);
    expect(html).toContain('"fullName":"Clara Ventura"');
  });
});
