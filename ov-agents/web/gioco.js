/* Pagina /gioco/ · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var lb = null, mode = "settimana";
  function drawLb() {
    var ol = document.getElementById("gLb"); var rows = lb ? lb[mode] : [];
    if (!rows || !rows.length) { ol.innerHTML = "<li class='g-empty'>Ancora nessuno in classifica: accedi con la firma e completa una missione.</li>"; return; }
    ol.innerHTML = rows.map(function (r) { return "<li><span>" + esc(r.wallet) + "</span><b>" + (mode === "settimana" ? r.settimana : r.totale) + "</b></li>"; }).join("");
  }
  function loadLb() { fetch("/api/ov-agents/leaderboard", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { lb = j; drawLb(); document.getElementById("gLbNote").textContent = "Solo wallet con accesso firmato, indirizzi abbreviati. " + j.nota + " Aggiornata " + j.aggiornato + "."; }).catch(function () {}); }
  function init() {
    var A = window.OVAgents; if (!A) return;
    if (/ourvelvet\.online$/.test(location.hostname)) document.getElementById("gHome").href = "/pay/";
    var box = document.getElementById("gChars");
    ["zdos", "ov", "paddle", "wand", "whip", "cuffs"].forEach(function (id) {
      var c = A.CH[id]; var b = document.createElement("button"); b.type = "button"; b.className = "g-ch";
      b.innerHTML = '<span class="g-av">' + A.AV[id] + "</span><b>" + esc(c.name) + "</b><small>" + esc(c.role) + "</small>";
      b.onclick = function () { A.open(id); }; box.appendChild(b);
    });
    A.renderAll(document.getElementById("gMis"));
    document.addEventListener("ova-points", function () { loadLb(); });
    document.querySelectorAll(".g-tabs button").forEach(function (b) { b.onclick = function () { mode = b.getAttribute("data-lb"); document.querySelectorAll(".g-tabs button").forEach(function (x) { x.classList.toggle("on", x === b); }); drawLb(); }; });
    loadLb();
  }
  if (window.OVAgents) init(); else document.addEventListener("ova-ready", init);
})();
