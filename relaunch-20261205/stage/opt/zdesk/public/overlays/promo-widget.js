/* Carta «Sponsorizzato» per home, launcher e ZDESK. Nessuno stile nuovo: riusa le classi già presenti. © ZDOS1.3 */
(function () {
  var mount = document.getElementById("promo-evidenza");
  if (!mount) return;
  var origin = "https://x-zdos.it";
  try {
    if (location.origin && /x-zdos\.it$/.test(location.hostname)) origin = location.origin;
  } catch (e) {}
  var api = origin + "/api/promo/live";
  var kind = mount.getAttribute("data-promo") || (document.body && document.querySelector(".zl-card") ? "launcher" : (document.querySelector("footer.foot") && !document.querySelector("a.zl") ? "zdesk" : "home"));

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function cardHome(s) {
    var a = el("a", "zl");
    a.href = origin + s.href;
    a.rel = "noopener nofollow";
    var k = el("span", "zl-k", "Sponsorizzato");
    var d = el("span", "zl-d");
    var b = document.createElement("b");
    b.textContent = s.name;
    d.appendChild(b);
    d.appendChild(document.createTextNode(" — " + (s.text || "")));
    var go = el("span", "zl-go", "→");
    a.appendChild(k); a.appendChild(d); a.appendChild(go);
    return a;
  }
  function cardLauncher(s) {
    var art = el("div", "zl-card");
    var h = document.createElement("h2");
    h.textContent = s.name;
    var badge = el("span", "zl-badge", "Sponsorizzato");
    var p = el("p", "zl-sub", s.text || "");
    var meta = el("p", "zl-note", (s.uniqueClicks || 0) + " clic unici · spazio a pagamento, 24 ore");
    var a = el("a", "zl-btn sm", "Apri il progetto");
    a.href = origin + s.href;
    a.rel = "noopener nofollow";
    art.appendChild(badge); art.appendChild(h); art.appendChild(p); art.appendChild(meta); art.appendChild(a);
    return art;
  }
  function cardDesk(s) {
    var p = document.createElement("p");
    var lab = document.createElement("strong");
    lab.textContent = "Sponsorizzato · ";
    var a = document.createElement("a");
    a.href = origin + s.href;
    a.rel = "noopener nofollow";
    a.textContent = s.name + (s.text ? " — " + s.text : "");
    p.appendChild(lab); p.appendChild(a);
    return p;
  }

  fetch(api, { cache: "no-store", credentials: "omit" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.ok || !data.slots || !data.slots.length) return;
      mount.innerHTML = "";
      if (kind === "launcher") {
        var wrap = el("div", "zl-grid two");
        var title = el("p", "zl-note", "In evidenza · spazi sponsorizzati, a pagamento, 24 ore. I clic sono reali.");
        mount.appendChild(title);
        data.slots.forEach(function (s) { wrap.appendChild(cardLauncher(s)); });
        mount.appendChild(wrap);
      } else if (kind === "zdesk") {
        data.slots.forEach(function (s) { mount.appendChild(cardDesk(s)); });
      } else {
        data.slots.forEach(function (s) { mount.appendChild(cardHome(s)); });
      }
    })
    .catch(function () {});
})();
