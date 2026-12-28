/*
 * Shows ancestors the root descends from by more than one line (cousin marriages).
 *   - tree cards (#explorer): a "×N" badge in the bottom-left corner
 *   - tree legend (#xpLegend): a button with the count, which fades everybody else
 *   - profile panel (#xpPanel): "Descends through": the children the lines pass through, then every line with its confidence
 * The lines come from generations.js (window.__gx.INFO[id].slots). Same rules as linesTo in src/lib/generations.ts.
 */
(function () {
  "use strict";
  var gx = window.__gx, tree = document.getElementById("explorer"), panel = document.getElementById("xpPanel");
  if (!gx || !tree) return;
  var P = gx.P, many = {}, any = false;
  P.forEach(function (p) {
    var I = gx.INFO[p.id];
    if (I && I.n > 1) many[p.i] = any = I;
  });
  if (!any) return;

  /** Lines listed in full in the panel; an ancestor far back can have hundreds. */
  var MAX = 12;
  var T = {
    pt: {
      tag: "Repetidos", show: "Destacar quem aparece em mais de uma linha",
      badge: function (n) { return "Antepassado por " + n + " linhas"; },
      through: "Descende por", lines: function (n) { return n === 1 ? "1 linha" : n + " linhas"; },
      all: function (n) { return "Ver as " + n + " linhas"; }, more: function (n) { return "e mais " + n; },
      conf: function (c, b) { return "confiança " + c + ", " + b; }, bands: ["comprovada", "provável", "fraca", "especulativa"],
    },
    en: {
      tag: "Repeated", show: "Highlight people who appear in more than one line",
      badge: function (n) { return "An ancestor by " + n + " lines"; },
      through: "Descends through", lines: function (n) { return n === 1 ? "1 line" : n + " lines"; },
      all: function (n) { return "See all " + n + " lines"; }, more: function (n) { return "and " + n + " more"; },
      conf: function (c, b) { return "confidence " + c + ", " + b; }, bands: ["proven", "probable", "weak", "speculative"],
    },
  };
  function lang() { return (document.documentElement.lang || "pt").indexOf("en") === 0 ? "en" : "pt"; }

  /** People from the root to the holder of an Ahnentafel number. Division, not bit shifts: numbers pass 2^32. */
  function line(a) {
    var sides = [], out = [gx.G[1][0].i];
    for (; a > 1; a = Math.floor(a / 2)) sides.unshift(a % 2);
    sides.forEach(function (m) { var c = P[out[out.length - 1]]; out.push(m ? c.m : c.f); });
    return out;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function badge(g, n) {
    var bg = g.querySelector(".xc-bg");
    if (!bg) return;
    var w = +bg.getAttribute("width"), h = +bg.getAttribute("height"), k = w / 128, label = "×" + n, bw = 12 + label.length * 9;
    var b = document.createElementNS("http://www.w3.org/2000/svg", "g");
    b.setAttribute("class", "xc-rep");
    b.setAttribute("transform", "translate(" + (-w / 2 + 6 * k) + " " + (h / 2 - 8 * k) + ") scale(" + (k * 0.8).toFixed(3) + ")");
    b.innerHTML = '<rect x="-15" y="-13" width="' + bw + '" height="26" rx="13"/><text x="' + (bw / 2 - 15) + '" y="5.5" text-anchor="middle">' + label + "</text>";
    g.appendChild(b);
    g.classList.add("rep");
  }

  function family(i) {
    var w = T[lang()], I = many[i], lines = I.slots.map(function (s) { return { via: line(s.a), c: s.c }; })
      .sort(function (x, y) { return y.c - x.c || x.via.length - y.via.length; });
    var box = el("div", "xp-rep"), dl = el("dl", "xp-facts"), row = el("div"), dd = el("dd"), kids = [];
    row.appendChild(el("dt", "", w.through));
    row.appendChild(dd);
    dl.appendChild(row);
    box.appendChild(dl);
    lines.forEach(function (l) {
      var kid = l.via[l.via.length - 2], k = kids.filter(function (x) { return x.i === kid; })[0];
      if (k) k.n++; else kids.push({ i: kid, n: 1 });
    });
    kids.forEach(function (k) {
      var b = el("button", "xp-kin", P[k.i].n);
      b.type = "button";
      b.setAttribute("data-rep", k.i);
      b.appendChild(el("small", "", w.lines(k.n)));
      dd.appendChild(b);
    });
    var det = el("details"), ol = el("ol");
    det.appendChild(el("summary", "ui", w.all(lines.length)));
    lines.slice(0, MAX).forEach(function (l) {
      var li = el("li"), c = l.c, band = c >= 0.8 ? 0 : c >= 0.5 ? 1 : c >= 0.2 ? 2 : 3;
      li.appendChild(el("span", "", l.via.slice(1, -1).map(function (x) { return P[x].n; }).join(" → ")));
      li.appendChild(el("small", "", w.conf(Math.round(c * 100) + "%", w.bands[band])));
      ol.appendChild(li);
    });
    det.appendChild(ol);
    if (lines.length > MAX) det.appendChild(el("p", "", w.more(lines.length - MAX)));
    box.appendChild(det);
    return box;
  }

  var on = false;
  function mark() {
    var w = T[lang()], count = 0;
    tree.querySelectorAll(".xn[data-i]").forEach(function (g) {
      var I = many[g.getAttribute("data-i")];
      if (!I) return;
      count++;
      if (!g.querySelector(".xc-rep")) badge(g, I.n);
      var b = g.querySelector(".xc-rep");
      if (b && b.getAttribute("aria-label") !== w.badge(I.n)) b.setAttribute("aria-label", w.badge(I.n));
    });

    // The legend is rebuilt on every region click, root or language change: put the button back.
    var legend = document.getElementById("xpLegend"), btn = document.getElementById("repBtn");
    if (legend && legend.firstChild) {
      if (!btn) {
        btn = el("button", "nodoc-btn");
        btn.type = "button";
        btn.id = "repBtn";
        btn.appendChild(el("i", "rep-ic", "×N"));
        btn.appendChild(el("span"));
        btn.appendChild(el("b"));
        btn.addEventListener("click", function () { on = !on; mark(); });
        legend.appendChild(btn);
      }
      if (btn.children[1].textContent !== w.tag) { btn.children[1].textContent = w.tag; btn.title = w.show; }
      if (btn.children[2].textContent !== String(count)) btn.children[2].textContent = String(count);
      btn.setAttribute("aria-pressed", String(on));
      btn.disabled = !count && !on;
    }
    tree.classList.toggle("rep-on", on);

    var XP = window.__xp, box = panel && panel.querySelector(".xp-rep");
    if (!panel || !XP) return;
    var key = XP.S.sel + lang(), want = many[XP.S.sel] && panel.querySelector(".xp-id");
    if (box && (!want || box.getAttribute("data-key") !== key)) { box.remove(); box = null; }
    if (want && !box) {
      box = family(XP.S.sel);
      box.setAttribute("data-key", key);
      var after = panel.querySelector(".xp-fam") || panel.querySelector(".xp-facts");
      if (after) after.parentNode.insertBefore(box, after.nextSibling); else panel.appendChild(box);
    }
  }
  if (panel) panel.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-rep]");
    if (!b || !window.__xp) return;
    window.__xp.select(+b.getAttribute("data-rep"), { center: true });
    var name = document.getElementById("xpPName");
    if (name) name.focus();
  });

  var pending = false;
  function queue() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; mark(); }); }
  ["xpNodes", "xpLegend", "xpPanel"].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) new MutationObserver(queue).observe(e, { childList: true });
  });
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  mark();
})();
