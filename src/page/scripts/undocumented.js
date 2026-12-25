/*
 * Marks people whose evidence is missing or weak:
 *   - nodoc: no row of data.docs names them;
 *   - weak: rows name them, but all are weak sources (7th field of the row: shared trees, studies whose link is unproven).
 * Living people are left out: their papers are never listed, so the mark would say nothing.
 *   - tree cards (#explorer): a badge in the bottom-right corner (star top-right, chain top-left)
 *   - tree legend (#xpLegend): one button per mark with the count, which fades everybody else
 *   - profile panel (#xpPanel) and search results (#xsearch): the same sign, with words
 *   - lists of sources (rows with data-weak): the weak sign on each weak source, whoever it names
 * Same rules as src/lib/documents.ts.
 */
(function () {
  "use strict";
  var dataEl = document.getElementById("data"), tree = document.getElementById("explorer");
  if (!dataEl || !tree) return;
  var data = JSON.parse(dataEl.textContent), named = {}, good = {}, weakRows = false;
  data.docs.forEach(function (d) {
    if (d[6]) weakRows = true;
    d[5].forEach(function (i) { named[i] = true; if (!d[6]) good[i] = true; });
  });

  // A question mark.
  var WEAK_SIGN = '<circle r="15"/><path class="q" d="M-5-4.5A5 5 0 1 1 2 .2Q0 1.2 0 4"/><circle class="dot" cy="8.6" r="1.7"/>';
  /** cls: prefix of the classes and of the button id. sign: drawn around 0,0 in a circle of radius 15. */
  var MARKS = [
    {
      cls: "nodoc", who: {}, any: false,
      // A page with a folded corner, crossed out.
      sign: '<circle r="15"/><path class="pg" d="M-6-9H3L7-5V9H-6Z"/><path class="no" d="M-10 10L10-10"/>',
      pt: { tag: "Sem documento", note: "Ainda não encontramos nenhum documento desta pessoa. Os dados vêm de árvores compartilhadas ou de documentos de parentes.", show: "Destacar quem ainda não tem documento" },
      en: { tag: "No document", note: "No document has been found for this person yet. What is shown comes from shared trees or from relatives’ documents.", show: "Highlight people without a document" },
    },
    {
      cls: "weak", who: {}, any: false,
      sign: WEAK_SIGN,
      pt: { tag: "Só fonte fraca", note: "As fontes desta pessoa são árvores sem documento ou estudos cuja ligação não está provada. Falta um documento que confirme.", show: "Destacar quem só tem fontes fracas" },
      en: { tag: "Weak sources only", note: "This person’s sources are undocumented trees or studies whose link is unproven. A document that confirms them is still missing.", show: "Highlight people with weak sources only" },
    },
  ];
  var ROW = {
    pt: { tag: "Fonte fraca", why: "Árvore sem documento, ou estudo cuja ligação não está provada" },
    en: { tag: "Weak source", why: "An undocumented tree, or a study whose link is unproven" },
  };
  data.people.forEach(function (p, i) {
    if (p[3] || good[i]) return;
    var m = MARKS[named[i] ? 1 : 0];
    m.who[i] = m.any = true;
  });
  MARKS = MARKS.filter(function (m) { return m.any; });
  if (!MARKS.length && !weakRows) return;

  function lang() { return (document.documentElement.lang || "pt").indexOf("en") === 0 ? "en" : "pt"; }
  function icon(cls, sign) { return '<svg class="' + cls + '-ic" viewBox="-17 -17 34 34" aria-hidden="true">' + sign + "</svg>"; }

  function badge(g, m) {
    var bg = g.querySelector(".xc-bg");
    if (!bg) return;
    var w = +bg.getAttribute("width"), h = +bg.getAttribute("height"), k = w / 128;
    var b = document.createElementNS("http://www.w3.org/2000/svg", "g");
    b.setAttribute("class", "xc-" + m.cls);
    b.setAttribute("transform", "translate(" + (w / 2 - 6 * k) + " " + (h / 2 - 8 * k) + ") scale(" + (k * 0.8).toFixed(3) + ")");
    b.innerHTML = m.sign;
    g.appendChild(b);
    g.classList.add(m.cls);
    var name = g.querySelector("title");
    if (name) name.setAttribute("data-name", name.textContent);
  }

  /** The mark whose people are highlighted, or null. */
  var on = null;
  function mark() {
    MARKS.forEach(markPeople);
    if (weakRows) markRows();
  }

  function markPeople(m) {
    var w = m[lang()], count = 0;
    tree.querySelectorAll(".xn[data-i]").forEach(function (g) {
      if (!m.who[g.getAttribute("data-i")]) return;
      count++;
      if (!g.querySelector(".xc-" + m.cls)) badge(g, m);
      var name = g.querySelector("title"), said = name && name.getAttribute("data-name") + " · " + w.tag;
      if (name && name.textContent !== said) name.textContent = said;
    });

    // The legend is rebuilt on every region click, root or language change: put the button back.
    var legend = document.getElementById("xpLegend"), btn = document.getElementById(m.cls + "Btn");
    if (legend && legend.firstChild) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = m.cls + "Btn";
        btn.className = "nodoc-btn";
        btn.innerHTML = icon(m.cls, m.sign) + "<span></span><b></b>";
        btn.addEventListener("click", function () { on = on === m ? null : m; mark(); });
        legend.appendChild(btn);
      }
      if (btn.children[1].textContent !== w.tag) { btn.children[1].textContent = w.tag; btn.title = w.show; }
      if (btn.children[2].textContent !== String(count)) btn.children[2].textContent = String(count);
      btn.setAttribute("aria-pressed", String(on === m));
      btn.disabled = !count && on !== m;
    }
    tree.classList.toggle(m.cls + "-on", on === m);

    var panel = document.getElementById("xpPanel"), XP = window.__xp, box = panel && panel.querySelector(".xp-" + m.cls);
    if (panel && XP) {
      var want = !!m.who[XP.S.sel] && !!panel.querySelector(".xp-id");
      if (box && (!want || box.lastChild.lastChild.textContent !== w.note)) { box.remove(); box = null; }
      if (want && !box) {
        box = document.createElement("p");
        box.className = "xp-" + m.cls + " ui";
        box.innerHTML = icon(m.cls, m.sign) + "<span><b></b> <span></span></span>";
        box.querySelector("b").textContent = w.tag + ".";
        box.lastChild.lastChild.textContent = w.note;
        var anchor = panel.querySelector(".xp-origin") || panel.querySelector("h3");
        anchor.parentNode.insertBefore(box, anchor.nextSibling);
      }
    }

    document.querySelectorAll("#xsearch li[data-i] .xq-n").forEach(function (n) {
      if (!m.who[n.parentNode.getAttribute("data-i")] || n.querySelector("." + m.cls + "-ic")) return;
      var s = document.createElement("span");
      s.className = "xq-" + m.cls;
      s.setAttribute("role", "img");
      s.setAttribute("aria-label", w.tag);
      s.title = w.tag;
      s.innerHTML = icon(m.cls, m.sign);
      n.appendChild(s);
    });
  }

  /** The sign and its words before the archive's name, in the profile, the drawer and the Documents page. */
  function markRows() {
    var w = ROW[lang()];
    document.querySelectorAll("li[data-weak]").forEach(function (li) {
      var line = li.querySelector("small, .src"), s = li.querySelector(".weak-src");
      if (!line || (s && s.lastChild.textContent === w.tag)) return;
      if (!s) {
        s = document.createElement("span");
        s.className = "weak-src";
        s.innerHTML = icon("weak", WEAK_SIGN) + "<span></span>";
        line.insertBefore(s, line.firstChild);
      }
      s.title = w.why;
      s.lastChild.textContent = w.tag;
    });
  }

  var pending = false;
  function queue() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; mark(); }); }
  ["xpNodes", "xpLegend", "xpPanel", "xsearch", "dBody", "doclist"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) new MutationObserver(queue).observe(el, { childList: true, subtree: id === "xsearch" });
  });
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  mark();
})();
