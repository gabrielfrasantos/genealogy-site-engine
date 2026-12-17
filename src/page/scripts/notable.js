
(function(){
  var NOTABLE = JSON.parse(document.getElementById("site").textContent).notable||{};
  var dataEl = document.getElementById("data"); if (!dataEl) return;
  var people = JSON.parse(dataEl.textContent).people, byI = {};
  people.forEach(function (p, i) { if (NOTABLE[p[0]]) byI[i] = NOTABLE[p[0]]; });
  var SVGNS = "http://www.w3.org/2000/svg";
  function starPath(r) {
    var d = "";
    for (var j = 0; j < 10; j++) { var a = Math.PI / 5 * j - Math.PI / 2, rr = j % 2 ? r * 0.45 : r; d += (j ? "L" : "M") + (Math.cos(a) * rr).toFixed(2) + " " + (Math.sin(a) * rr).toFixed(2); }
    return d + "Z";
  }
  function en() { return (document.documentElement.lang || "pt").indexOf("en") === 0; }
  function stars() {
    document.querySelectorAll("#explorer .xn[data-i]").forEach(function (g) {
      var i = g.getAttribute("data-i"); if (!byI[i] || g.querySelector(".xc-star")) return;
      var bg = g.querySelector(".xc-bg"); if (!bg) return;
      var w = +bg.getAttribute("width"), h = +bg.getAttribute("height"), k = w / 128;
      var s = document.createElementNS(SVGNS, "path");
      s.setAttribute("class", "xc-star");
      s.setAttribute("d", starPath(20 * k));
      s.setAttribute("stroke-width", (2.2 * k).toFixed(2));
      s.setAttribute("transform", "translate(" + (w / 2 - 6 * k) + " " + (-h / 2 + 6 * k) + ")");
      g.appendChild(s);
    });
    document.querySelectorAll("#xsearch li[data-i] .xq-n").forEach(function (n) {
      var i = n.parentNode.getAttribute("data-i"); if (!byI[i] || n.querySelector(".xq-star")) return;
      var s = document.createElement("span"); s.className = "xq-star"; s.setAttribute("aria-hidden", "true"); s.textContent = "★"; n.appendChild(s);
    });
    var panel = document.getElementById("xpPanel"), sel = document.querySelector("#explorer .xn.sel");
    if (panel && sel) {
      var i = sel.getAttribute("data-i"), box = panel.querySelector(".xp-star");
      if (byI[i] && !box) {
        box = document.createElement("p"); box.className = "xp-star ui";
        box.innerHTML = "<b aria-hidden=\"true\">★</b><span></span>";
        box.lastChild.textContent = (en() ? "Historical figure. " : "Figura histórica. ") + byI[i][en() ? 1 : 0];
        var anchor = panel.querySelector(".xp-origin") || panel.querySelector("h2, h3");
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling); else panel.appendChild(box);
      } else if (!byI[i] && box) box.remove();
    }
  }
  var pending = false;
  function queue() { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; stars(); }); }
  function start() {
    ["explorer", "xsearch", "xpPanel"].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(queue).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); });
    queue();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
