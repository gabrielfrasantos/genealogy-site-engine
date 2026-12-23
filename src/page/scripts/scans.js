/* Document scans: a Documents tab in the profile panel, and a viewer that zooms to the person's part of the page.
   For signed-in family only: this page holds none of it; everything comes from private/ after the sign-in. */
(function () {
  "use strict";
  if (!JSON.parse(document.getElementById("site").textContent).scans) return;
  var XP = window.__xp, panel = document.getElementById("xpPanel");
  if (!XP || !panel) return;

  var T = {
    pt: { tabs: "Seções do perfil", profile: "Perfil", docs: "Documentos", loading: "Carregando documentos…",
      locked: "As imagens dos documentos são só para a família.", login: "Entrar para ver",
      error: "Não foi possível carregar os documentos.", retry: "Tentar de novo", none: "Ainda não há imagens de documentos desta pessoa.",
      pages: function (n) { return n + " páginas"; }, unmarked: "sem marcação", open: "Abrir", close: "Fechar", zin: "Aproximar", zout: "Afastar",
      whole: "Página inteira", person: "Ir para a pessoa", mark: "Destacar", prev: "Página anterior", next: "Próxima página",
      page: function (a, b) { return "Página " + a + " de " + b; }, people: "Pessoas neste documento", source: "Fonte", find: "Onde encontrar",
      archive: "Arquivo", coll: "Coleção", at: "Localização", online: "Registro online", orig: "Imagem original", origNote: "abre só para quem tem acesso ao arquivo",
      todo: "Falta", noSource: "Fonte a localizar", cite: "Citação", copy: "Copiar citação", copied: "Citação copiada.", noCopy: "Não foi possível copiar. Selecione o texto da citação.",
      draft: "Marcação proposta, ainda não conferida.", notHere: "Ainda sem marcação de onde esta pessoa aparece.",
      broken: "Não foi possível abrir a imagem. Recarregue a página e entre de novo.",
      k: { b: "Batismo", m: "Casamento", d: "Óbito", n: "Nascimento", v: "Registro civil", c: "Registro da igreja", p: "Inventário ou testamento", g: "Migração", s: "Censo", r: "Pesquisa", o: "Outro" } },
    en: { tabs: "Profile sections", profile: "Profile", docs: "Documents", loading: "Loading documents…",
      locked: "Document images are for the family only.", login: "Sign in to see them",
      error: "The documents could not be loaded.", retry: "Try again", none: "No document images for this person yet.",
      pages: function (n) { return n + " pages"; }, unmarked: "not marked", open: "Open", close: "Close", zin: "Zoom in", zout: "Zoom out",
      whole: "Whole page", person: "Go to the person", mark: "Highlight", prev: "Previous page", next: "Next page",
      page: function (a, b) { return "Page " + a + " of " + b; }, people: "People in this document", source: "Source", find: "Where to find it",
      archive: "Archive", coll: "Collection", at: "Location", online: "Online record", orig: "Original image", origNote: "opens only for people with access to the file",
      todo: "Missing", noSource: "Source to be found", cite: "Citation", copy: "Copy citation", copied: "Citation copied.", noCopy: "Could not copy. Select the citation text.",
      draft: "Proposed mark, not checked yet.", notHere: "Where this person appears is not marked yet.",
      broken: "The image could not be opened. Reload the page and sign in again.",
      k: { b: "Baptism", m: "Marriage", d: "Death", n: "Birth", v: "Civil record", c: "Church record", p: "Probate", g: "Migration", s: "Census", r: "Research", o: "Other" } }
  };
  function t() { return (document.documentElement.lang || "pt").indexOf("en") === 0 ? T.en : T.pt; }

  /** Element builder: text goes in as text, never as HTML. */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "on") for (var ev in attrs.on) e.addEventListener(ev, attrs.on[ev]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function svg(tag, attrs) {
    var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  var byId = {};
  XP.P.forEach(function (p) { byId[p.id] = p; });
  var fileUrl = function (f) { return "private/scan/" + encodeURIComponent(f); };
  /** Same short forms as data.docs; only http(s) links. */
  function docUrl(u) {
    if (!u) return null;
    if (u[0] === "~") return "https://www.familysearch.org/ark:/61903/" + u.slice(1);
    if (u[0] === "^") return "https://www.familysearch.org/photos/artifacts/" + u.slice(1);
    return /^https?:\/\//.test(u) ? u : null;
  }

  // ---- Source: where to find the document ---------------------------------------------------------
  function shortSource(s) { return [s.src, s.at || s.coll].filter(Boolean).join(", "); }
  function citation(s) {
    return [[s.t, s.d].filter(Boolean).join(", "), s.src, s.coll, s.at, docUrl(s.u)].filter(Boolean).join(". ") + (s.u ? "" : ".");
  }
  function sourceBox(s, w) {
    var url = docUrl(s.u), said = el("p", { class: "scn-said", role: "status" }), short = shortSource(s);
    var link = function (href, text) { return el("a", { href: href, target: "_blank", rel: "noopener", text: text }); };
    var row = function (name, value) { return value && el("div", {}, [el("dt", { text: name }), typeof value === "string" ? el("dd", { text: value }) : el("dd", {}, value)]); };
    var origs = s.pages.map(function (p, i) { return p.o && link(p.o, w.page(i + 1, s.pages.length)); }).filter(Boolean);
    return el("details", { class: "scn-src" }, [
      el("summary", {}, [el("b", { text: w.find }), el("span", { text: short || w.noSource })]),
      el("dl", {}, [row(w.archive, s.src), row(w.coll, s.coll), row(w.at, s.at), row(w.online, url && [link(url, url)]),
        row(w.orig, origs.length && origs.concat(el("small", { text: w.origNote }))), row(w.todo, s.todo), row(w.cite, citation(s))]),
      el("button", { type: "button", class: "scn-btn copy", text: w.copy, on: { click: function () {
        var no = function () { said.textContent = w.noCopy; };
        if (!navigator.clipboard) return no();
        navigator.clipboard.writeText(citation(s)).then(function () { said.textContent = w.copied; }, no);
      } } }), said]);
  }

  // ---- Loading ----------------------------------------------------------------------------------
  var state = "idle", list = [];
  function load() {
    state = "loading";
    // Access answers a signed-out visitor with a redirect to its login page: do not follow it from here.
    fetch("private/scans.json", { redirect: "manual", credentials: "same-origin" }).then(function (r) {
      if (r.type === "opaqueredirect" || r.status === 401 || r.status === 403) { state = "locked"; return null; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) { if (j) { list = j.scans; state = "ready"; } }).catch(function () { state = "error"; }).then(paint);
  }
  function scansOf(id) { return list.filter(function (s) { return Object.prototype.hasOwnProperty.call(s.people, id); }); }

  // ---- The tab ----------------------------------------------------------------------------------
  var TAB = "genealogia-docs-tab", onDocs = false;
  try { onDocs = sessionStorage.getItem(TAB) === "1"; sessionStorage.removeItem(TAB); } catch (e) {}
  var body = null;

  function setTab(docs, focus) {
    onDocs = docs;
    panel.classList.toggle("scn-on", docs);
    panel.querySelectorAll(".scn-tabs button").forEach(function (b) {
      var on = (b.id === "scnTabD") === docs;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    if (docs && state === "idle") load();
    paint();
  }
  /** The panel is rebuilt on every selection and language change: put the tabs back each time. */
  function mount() {
    var id = panel.querySelector(".xp-id"), p = XP.P[XP.S.sel];
    if (panel.querySelector(".scn-tabs")) return;
    if (!id || !p || p.L) { panel.classList.remove("scn-on"); return; }
    var w = t();
    var tab = function (docs) {
      return el("button", { type: "button", role: "tab", id: docs ? "scnTabD" : "scnTabP", text: docs ? w.docs : w.profile, "aria-controls": docs ? "scnBody" : null, on: { click: function () { setTab(docs); } } });
    };
    var tabs = el("div", { class: "scn-tabs ui", role: "tablist", "aria-label": w.tabs, on: { keydown: function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault(); setTab(!onDocs, true);
    } } }, [tab(false), tab(true)]);
    body = el("div", { class: "scn-body", id: "scnBody", role: "tabpanel", "aria-labelledby": "scnTabD" });
    id.after(tabs, body);
    setTab(onDocs);
  }
  function note(text, action) { return el("div", { class: "scn-note" }, [el("p", { text: text }), action]); }
  function paint() {
    if (!body || !body.isConnected || !onDocs) return;
    var w = t(), p = XP.P[XP.S.sel];
    body.setAttribute("aria-busy", String(state === "loading"));
    if (state === "loading" || state === "idle") return body.replaceChildren(note(w.loading));
    if (state === "locked")
      return body.replaceChildren(note(w.locked, el("a", { class: "scn-btn", href: "private/login?p=" + encodeURIComponent(p.id), text: w.login,
        on: { click: function () { try { sessionStorage.setItem(TAB, "1"); } catch (e) {} } } })));
    if (state === "error") return body.replaceChildren(note(w.error, el("button", { type: "button", class: "scn-btn", text: w.retry, on: { click: function () { load(); paint(); } } })));
    var mine = scansOf(p.id);
    if (!mine.length) return body.replaceChildren(note(w.none));
    body.replaceChildren(el("ul", { class: "scn-list" }, mine.map(function (s) {
      var marks = s.people[p.id], pg = s.pages[marks.length ? marks[0].p : 0];
      var pic = el("span", { class: "scn-th", "aria-hidden": "true" }, [el("img", { src: fileUrl(pg.th || pg.f), alt: "", loading: "lazy", width: pg.w, height: pg.h })]);
      marks.forEach(function (m) {
        if (s.pages[m.p] !== pg) return;
        var i = el("i", { class: m.draft ? "draft" : null });
        ["left", "top", "width", "height"].forEach(function (k, n) { i.style[k] = m.b[n] * 100 + "%"; });
        pic.appendChild(i);
      });
      var meta = [w.k[s.k], s.d, s.pages.length > 1 && w.pages(s.pages.length), !marks.length && w.unmarked].filter(Boolean).join(" · ");
      return el("li", {}, [el("button", { type: "button", on: { click: function () { view(s, p.id); } } }, [pic, el("span", {}, [el("b", { text: s.t }), el("small", { text: meta }), el("small", { class: !s.src ? "src todo" : "src", text: w.source + ": " + (shortSource(s) || w.noSource) })])])]);
    })));
  }

  // ---- Zoom (typed and tested in src/lib/scans.ts) -------------------------------------------------
  var PAD = 24;
  function fitPage(stage, page) {
    var z = Math.min((stage.w - 2 * PAD) / page.w, (stage.h - 2 * PAD) / page.h);
    return { z: z, x: (stage.w - page.w * z) / 2, y: (stage.h - page.h * z) / 2 };
  }
  function fitBoxes(stage, page, boxes) {
    var whole = fitPage(stage, page);
    if (!boxes.length) return whole;
    var min = function (f) { return Math.min.apply(null, boxes.map(f)); }, max = function (f) { return Math.max.apply(null, boxes.map(f)); };
    var x0 = min(function (b) { return b[0]; }) * page.w, y0 = min(function (b) { return b[1]; }) * page.h;
    var x1 = max(function (b) { return b[0] + b[2]; }) * page.w, y1 = max(function (b) { return b[1] + b[3]; }) * page.h;
    var z = Math.max(whole.z, Math.min(2, (stage.w - 2 * PAD) / ((x1 - x0) * 1.1), (stage.h - 2 * PAD) / ((y1 - y0) * 1.5)));
    return { z: z, x: stage.w / 2 - (x0 + x1) / 2 * z, y: stage.h / 2 - (y0 + y1) / 2 * z };
  }

  // ---- The viewer -------------------------------------------------------------------------------
  function view(s, pid) {
    var w = t(), page = 0, v = { z: 1, x: 0, y: 0 }, lit = true, held = new Map(), byHand = false;
    var stage = el("div", { class: "scn-stage", tabindex: "0", role: "group", "aria-label": s.t });
    var sheet = el("div", { class: "scn-sheet" }), status = el("p", { class: "scn-status", role: "status" });
    var btn = function (cls, label, text, fn) { return el("button", { type: "button", class: "scn-btn " + cls, "aria-label": label, title: label, text: text, on: { click: fn } }); };
    var prev = btn("prev", w.prev, "‹", function () { go(page - 1); }), next = btn("next", w.next, "›", function () { go(page + 1); });
    var count = el("span", { class: "scn-count" });
    var mark = btn("mark", w.mark, w.mark, function () { lit = !lit; draw(); });
    var person = btn("person", w.person, w.person, function () { toPerson(); });
    var chips = el("div", { class: "scn-people", role: "group", "aria-label": w.people }, Object.keys(s.people).filter(function (id) { return byId[id]; }).map(function (id) {
      return el("button", { type: "button", "data-pid": id, text: byId[id].n, on: { click: function () { pid = id; toPerson(); } } });
    }));
    var dlg = el("dialog", { class: "scn-dlg ui", "aria-labelledby": "scnTitle" }, [
      el("header", {}, [
        el("div", {}, [el("h2", { id: "scnTitle", text: s.t }), el("p", {}, [
          document.createTextNode([w.k[s.k], s.d].filter(Boolean).join(" · "))]), sourceBox(s, w)]),
        btn("close", w.close, "×", function () { dlg.close(); })]),
      stage,
      el("div", { class: "scn-foot" }, [
        el("div", { class: "scn-tools" }, [s.pages.length > 1 && prev, s.pages.length > 1 && count, s.pages.length > 1 && next,
          btn("out", w.zout, "−", function () { zoom(1 / 1.4); }), btn("in", w.zin, "+", function () { zoom(1.4); }),
          btn("whole", w.whole, w.whole, function () { byHand = false; whole = true; set(fitPage(size(), s.pages[page])); }), person, mark]),
        status, chips])
    ]);
    var whole = false;

    function size() { return { w: stage.clientWidth, h: stage.clientHeight }; }
    function marksHere() { return s.people[pid].filter(function (m) { return m.p === page; }); }
    function set(n) { v = n; sheet.style.transform = "translate(" + v.x + "px," + v.y + "px) scale(" + v.z + ")"; }
    /** Zoom around a point of the stage (its middle by default). */
    function zoom(f, cx, cy) {
      var st = size(), min = fitPage(st, s.pages[page]).z * 0.5, z = Math.max(min, Math.min(6, v.z * f));
      if (cx == null) { cx = st.w / 2; cy = st.h / 2; }
      byHand = true;
      set({ z: z, x: cx - (cx - v.x) * z / v.z, y: cy - (cy - v.y) * z / v.z });
    }
    function toPerson() {
      var m = s.people[pid];
      if (m.length && !marksHere().length) page = m[0].p;
      lit = true; byHand = false; whole = false;
      draw(); refit();
    }
    function refit() { set(whole ? fitPage(size(), s.pages[page]) : fitBoxes(size(), s.pages[page], marksHere().map(function (m) { return m.b; }))); }
    function go(n) { if (n < 0 || n >= s.pages.length) return; page = n; byHand = false; whole = false; draw(); refit(); }
    function draw() {
      var pg = s.pages[page], here = marksHere(), any = s.people[pid].length > 0;
      if (sheet.dataset.f !== pg.f) {
        sheet.dataset.f = pg.f;
        sheet.style.width = pg.w + "px"; sheet.style.height = pg.h + "px";
        sheet.replaceChildren(el("img", { src: fileUrl(pg.f), alt: s.t + ", " + w.page(page + 1, s.pages.length), draggable: "false", on: { error: function () { status.textContent = w.broken; } } }));
      }
      var old = sheet.querySelector("svg"); if (old) old.remove();
      if (lit && here.length) {
        var g = svg("svg", { viewBox: "0 0 " + pg.w + " " + pg.h, "aria-hidden": "true" }), hole = "M0 0H" + pg.w + "V" + pg.h + "H0Z";
        here.forEach(function (m) { hole += "M" + m.b[0] * pg.w + " " + m.b[1] * pg.h + "v" + m.b[3] * pg.h + "h" + m.b[2] * pg.w + "v" + -m.b[3] * pg.h + "z"; });
        g.appendChild(svg("path", { d: hole, "class": "dim", "fill-rule": "evenodd" }));
        here.forEach(function (m) { g.appendChild(svg("rect", { x: m.b[0] * pg.w, y: m.b[1] * pg.h, width: m.b[2] * pg.w, height: m.b[3] * pg.h, "class": m.draft ? "box draft" : "box" })); });
        sheet.appendChild(g);
      }
      status.textContent = !any ? w.notHere : here.some(function (m) { return m.draft; }) ? w.draft : "";
      count.textContent = w.page(page + 1, s.pages.length);
      prev.disabled = page === 0; next.disabled = page === s.pages.length - 1;
      mark.setAttribute("aria-pressed", String(lit)); mark.disabled = !here.length; person.disabled = !any;
      chips.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pid") === pid)); });
    }

    stage.addEventListener("wheel", function (e) {
      e.preventDefault();
      var r = stage.getBoundingClientRect();
      zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 200), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    stage.addEventListener("pointerdown", function (e) { stage.setPointerCapture(e.pointerId); held.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    stage.addEventListener("pointermove", function (e) {
      var was = held.get(e.pointerId); if (!was) return;
      var other = null; held.forEach(function (p, id) { if (id !== e.pointerId) other = p; });
      byHand = true;
      if (other) {
        var r = stage.getBoundingClientRect(), d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 10) zoom(d1 / d0, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top);
        set({ z: v.z, x: v.x + (e.clientX - was.x) / 2, y: v.y + (e.clientY - was.y) / 2 });
      } else set({ z: v.z, x: v.x + e.clientX - was.x, y: v.y + e.clientY - was.y });
      held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    ["pointerup", "pointercancel"].forEach(function (n) { stage.addEventListener(n, function (e) { held.delete(e.pointerId); }); });
    stage.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (step) { byHand = true; set({ z: v.z, x: v.x + step[0], y: v.y + step[1] }); }
      else if (e.key === "+" || e.key === "=") zoom(1.4);
      else if (e.key === "-") zoom(1 / 1.4);
      else return;
      e.preventDefault();
    });
    // The page behind has its own Escape and Ctrl+K: they must not act while the viewer is open.
    dlg.addEventListener("keydown", function (e) { e.stopPropagation(); });
    var ro = new ResizeObserver(function () { if (!byHand) refit(); });
    dlg.addEventListener("close", function () { ro.disconnect(); dlg.remove(); });

    stage.appendChild(sheet);
    document.body.appendChild(dlg);
    dlg.showModal();
    toPerson();
    ro.observe(stage);
    stage.focus();
  }

  window.__scn = { fitPage: fitPage, fitBoxes: fitBoxes };
  new MutationObserver(mount).observe(panel, { childList: true });
  mount();
})();
