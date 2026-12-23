/*SLVMARK*/
/*
 * Marks people who held others in bondage (site.json "slv": id → [summary, source, names, kind?]).
 * kind: "enslaved" (default), "indigenous" (Indigenous captives / "administrados") or "both".
 *   - tree cards (#explorer): a chain badge in the top-left corner (the notable star sits top-right)
 *   - search results (#xsearch) and chips/cards with data-id: a ⛓ after the name
 *   - profile panel (#xpPanel) and the document drawer (#dBody): a note with summary, source and names
 * The page re-renders often, so it rescans on DOM changes and every 1.5 s (tests wait SCAN_MS for it).
 */
(function () {
  var SLV = JSON.parse(document.getElementById("site").textContent).slv || {};
  if (!Object.keys(SLV).length) return;
  var dataEl = document.getElementById("data");
  var people = dataEl ? JSON.parse(dataEl.textContent).people : [];
  var byI = {};
  people.forEach(function (p, i) { if (SLV[p[0]]) byI[i] = p[0]; });
  var SVGNS = "http://www.w3.org/2000/svg";
  var LABEL = {
    pt: { enslaved: "Manteve pessoas escravizadas", indigenous: "Manteve indígenas cativos ou administrados", both: "Manteve pessoas escravizadas e indígenas cativos", src: "Fonte", names: "Nomeadas no documento" },
    en: { enslaved: "Held enslaved people", indigenous: "Held Indigenous people captive or as “administrados”", both: "Held enslaved and Indigenous people", src: "Source", names: "Named in the document" },
  };
  function T() { return LABEL[(document.documentElement.lang || "pt").indexOf("en") === 0 ? "en" : "pt"]; }
  function kindOf(d) { return d[3] === "indigenous" || d[3] === "both" ? d[3] : "enslaved"; }
  function label(d) { return T()[kindOf(d)]; }

  function glyph(cls, d) {
    var s = document.createElement("span");
    s.className = cls;
    s.textContent = "⛓";
    s.setAttribute("title", label(d) + ": " + d[0] + ". " + T().src + ": " + d[1] + ".");
    s.setAttribute("aria-label", label(d));
    return s;
  }

  /** The note used in the profile panel and the drawer. */
  function note(cls, d) {
    var p = document.createElement("p");
    p.className = cls;
    p.setAttribute("data-lang", T() === LABEL.en ? "en" : "pt");
    var b = document.createElement("b");
    b.textContent = label(d) + ":";
    p.appendChild(document.createTextNode("⛓ "));
    p.appendChild(b);
    p.appendChild(document.createTextNode(" " + d[0] + "."));
    p.appendChild(document.createElement("br"));
    p.appendChild(document.createTextNode(T().src + ": " + d[1] + "."));
    var nm = document.createElement("span");
    nm.className = "nm";
    nm.textContent = T().names + ": " + d[2] + ".";
    p.appendChild(nm);
    return p;
  }
  function curLang() { return T() === LABEL.en ? "en" : "pt"; }

  /** Chain badge on a tree card, sized like the notable star. */
  function badge(g, d) {
    var bg = g.querySelector(".xc-bg");
    if (!bg) return;
    var w = +bg.getAttribute("width"), h = +bg.getAttribute("height"), k = w / 128;
    var b = document.createElementNS(SVGNS, "g");
    b.setAttribute("class", "xc-slv");
    b.setAttribute("data-kind", kindOf(d));
    b.setAttribute("transform", "translate(" + (-w / 2 + 6 * k) + " " + (-h / 2 + 6 * k) + ") scale(" + k.toFixed(3) + ")");
    b.innerHTML =
      '<circle r="15"/>' +
      '<g transform="rotate(-35)"><rect x="-14" y="-3.6" width="10" height="7.2" rx="3.6"/><rect x="-5.5" y="-1.1" width="11" height="2.2" rx="1.1" class="mid"/><rect x="4" y="-3.6" width="10" height="7.2" rx="3.6"/></g>';
    var t = document.createElementNS(SVGNS, "title");
    t.textContent = label(d);
    b.appendChild(t);
    g.appendChild(b);
  }

  function scan() {
    // Tree cards.
    document.querySelectorAll("#explorer .xn[data-i]").forEach(function (g) {
      var id = byI[g.getAttribute("data-i")];
      if (id && !g.querySelector(".xc-slv")) badge(g, SLV[id]);
    });
    // Search results.
    document.querySelectorAll("#xsearch li[data-i] .xq-n").forEach(function (n) {
      var id = byI[n.parentNode.getAttribute("data-i")];
      if (id && !n.querySelector(".slv")) n.appendChild(glyph("slv", SLV[id]));
    });
    // Chips and generation cards that carry the person id.
    document.querySelectorAll("[data-id]").forEach(function (el) {
      var d = SLV[el.getAttribute("data-id")];
      if (!d || !(el instanceof HTMLElement)) return;
      var tgt = el.querySelector(".gx-tn, .gx-n") || el;
      if (!tgt.querySelector(".slv")) tgt.appendChild(glyph("slv", d));
    });
    // Profile panel of the selected tree card.
    var panel = document.getElementById("xpPanel"), sel = document.querySelector("#explorer .xn.sel");
    if (panel) {
      var box = panel.querySelector(".xp-slv"), id = sel && byI[sel.getAttribute("data-i")];
      if (box && (!id || box.getAttribute("data-id") !== id || box.getAttribute("data-lang") !== curLang())) { box.remove(); box = null; }
      if (id && !box) {
        box = note("xp-slv ui", SLV[id]);
        box.setAttribute("data-id", id);
        var anchor = panel.querySelector(".xp-star") || panel.querySelector(".xp-origin") || panel.querySelector("h2, h3");
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling); else panel.appendChild(box);
      }
    }
    // Document drawer: the person is found through their FamilySearch link.
    var body = document.getElementById("dBody");
    if (body) {
      var bar = body.querySelector(".slvbar");
      if (bar && bar.getAttribute("data-lang") !== curLang()) { bar.remove(); bar = null; }
      if (!bar) {
        var links = body.getElementsByTagName("a"), pid = null;
        for (var j = 0; j < links.length; j++) {
          var href = links[j].getAttribute("href") || "", at = href.indexOf("/tree/person/details/");
          if (at >= 0) { pid = href.slice(at + 21); break; }
        }
        if (!pid) pid = body.getAttribute("data-pid"); // no FamilySearch page: living, or a LOCAL- id
        if (pid && SLV[pid]) body.insertBefore(note("slvbar", SLV[pid]), body.firstChild);
      }
    }
  }

  var busy = false;
  function safeScan() {
    if (busy) return;
    busy = true;
    try { scan(); } catch (e) {}
    setTimeout(function () { busy = false; }, 60);
  }
  try { new MutationObserver(safeScan).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  if (document.readyState !== "loading") safeScan(); else document.addEventListener("DOMContentLoaded", safeScan);
  setInterval(safeScan, 1500);
})();
