/*
 * Marks people nobody has found a document for yet: no row of data.docs names them.
 * Living people are left out: their papers are never listed, so the mark would say nothing.
 *   - tree cards (#explorer): a "missing page" badge in the bottom-right corner (star top-right, chain top-left)
 *   - tree legend (#xpLegend): a button with the count, which fades everybody else
 *   - profile panel (#xpPanel) and search results (#xsearch): the same sign, with words
 * Same rule as src/lib/documents.ts.
 */
(function () {
  "use strict";
  var dataEl = document.getElementById("data"), tree = document.getElementById("explorer");
  if (!dataEl || !tree) return;
  var data = JSON.parse(dataEl.textContent), named = {}, bare = {}, any = false;
  data.docs.forEach(function (d) { d[5].forEach(function (i) { named[i] = true; }); });
  data.people.forEach(function (p, i) { if (!p[3] && !named[i]) bare[i] = any = true; });
  if (!any) return;

  var LABEL = {
    pt: { tag: "Sem documento", note: "Ainda não encontramos nenhum documento desta pessoa. Os dados vêm de árvores compartilhadas ou de documentos de parentes.", show: "Destacar quem ainda não tem documento" },
    en: { tag: "No document", note: "No document has been found for this person yet. What is shown comes from shared trees or from relatives’ documents.", show: "Highlight people without a document" },
  };
  function T() { return LABEL[(document.documentElement.lang || "pt").indexOf("en") === 0 ? "en" : "pt"]; }

  /** A page with a folded corner, crossed out; drawn around 0,0 in a circle of radius 15. */
  var SIGN = '<circle r="15"/><path class="pg" d="M-6-9H3L7-5V9H-6Z"/><path class="no" d="M-10 10L10-10"/>';
  function icon() { return '<svg class="nodoc-ic" viewBox="-17 -17 34 34" aria-hidden="true">' + SIGN + "</svg>"; }

  function badge(g) {
    var bg = g.querySelector(".xc-bg");
    if (!bg) return;
    var w = +bg.getAttribute("width"), h = +bg.getAttribute("height"), k = w / 128;
    var b = document.createElementNS("http://www.w3.org/2000/svg", "g");
    b.setAttribute("class", "xc-nodoc");
    b.setAttribute("transform", "translate(" + (w / 2 - 6 * k) + " " + (h / 2 - 8 * k) + ") scale(" + (k * 0.8).toFixed(3) + ")");
    b.innerHTML = SIGN;
    g.appendChild(b);
    g.classList.add("nodoc");
    var name = g.querySelector("title");
    if (name) name.setAttribute("data-name", name.textContent);
  }

  var on = false;
  function mark() {
    var w = T(), count = 0;
    tree.querySelectorAll(".xn[data-i]").forEach(function (g) {
      if (!bare[g.getAttribute("data-i")]) return;
      count++;
      if (!g.querySelector(".xc-nodoc")) badge(g);
      var name = g.querySelector("title"), said = name && name.getAttribute("data-name") + " · " + w.tag;
      if (name && name.textContent !== said) name.textContent = said;
    });

    // The legend is rebuilt on every region click, root or language change: put the button back.
    var legend = document.getElementById("xpLegend"), btn = document.getElementById("nodocBtn");
    if (legend && legend.firstChild) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "nodocBtn";
        btn.className = "nodoc-btn";
        btn.innerHTML = icon() + "<span></span><b></b>";
        btn.addEventListener("click", function () { on = !on; mark(); });
        legend.appendChild(btn);
      }
      if (btn.children[1].textContent !== w.tag) { btn.children[1].textContent = w.tag; btn.title = w.show; }
      if (btn.children[2].textContent !== String(count)) btn.children[2].textContent = String(count);
      btn.setAttribute("aria-pressed", String(on));
      btn.disabled = !count && !on;
    }
    tree.classList.toggle("nodoc-on", on);

    var panel = document.getElementById("xpPanel"), XP = window.__xp, box = panel && panel.querySelector(".xp-nodoc");
    if (panel && XP) {
      var want = !!bare[XP.S.sel] && !!panel.querySelector(".xp-id");
      if (box && (!want || box.lastChild.lastChild.textContent !== w.note)) { box.remove(); box = null; }
      if (want && !box) {
        box = document.createElement("p");
        box.className = "xp-nodoc ui";
        box.innerHTML = icon() + "<span><b></b> <span></span></span>";
        box.querySelector("b").textContent = w.tag + ".";
        box.lastChild.lastChild.textContent = w.note;
        var anchor = panel.querySelector(".xp-origin") || panel.querySelector("h3");
        anchor.parentNode.insertBefore(box, anchor.nextSibling);
      }
    }

    document.querySelectorAll("#xsearch li[data-i] .xq-n").forEach(function (n) {
      if (!bare[n.parentNode.getAttribute("data-i")] || n.querySelector(".nodoc-ic")) return;
      var s = document.createElement("span");
      s.className = "xq-nodoc";
      s.setAttribute("role", "img");
      s.setAttribute("aria-label", w.tag);
      s.title = w.tag;
      s.innerHTML = icon();
      n.appendChild(s);
    });
  }

  var pending = false;
  function queue() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; mark(); }); }
  ["xpNodes", "xpLegend", "xpPanel", "xsearch"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) new MutationObserver(queue).observe(el, { childList: true, subtree: id === "xsearch" });
  });
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  mark();
})();
