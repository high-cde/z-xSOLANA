(function () {
  "use strict";
  var GATE_KEY = "ov-studio-18";
  var kind = "image";
  var $ = function (id) { return document.getElementById(id); };
  var PRESETS = [
    { t: "Velluto e oro", p: "Natura morta con drappeggio di velluto cremisi e un candelabro dorato, luce da studio, nessun volto" },
    { t: "Ritratto editoriale", p: "Ritratto editoriale di una donna adulta inventata, abito di velluto cremisi, luce dorata da studio, vestita, non è una persona reale" },
    { t: "Club al neon", p: "Interno di un club al neon viola e ciano, palco vuoto, velluto e acciaio, atmosfera cinematografica, senza persone" },
    { t: "Robot in velluto", p: "Piccolo robot stilizzato in giacca di velluto bordeaux, sfondo scuro con bagliori oro, illustrazione, personaggio inventato" }
  ];

  function showGate(on) {
    var g = $("gate");
    if (!g) return;
    g.hidden = !on;
    document.body.style.overflow = on ? "hidden" : "";
  }

  function setGuard(msg, cls) {
    var g = $("guard");
    if (!g) return;
    g.textContent = msg || "";
    g.className = "guard" + (cls ? " " + cls : "");
  }

  function setKind(next) {
    kind = next === "video" ? "video" : "image";
    var img = $("kindImg");
    var vid = $("kindVid");
    if (img) { img.classList.toggle("on", kind === "image"); img.setAttribute("aria-pressed", String(kind === "image")); }
    if (vid) { vid.classList.toggle("on", kind === "video"); vid.setAttribute("aria-pressed", String(kind === "video")); }
    var inp = $("prompt");
    if (inp) inp.placeholder = kind === "video"
      ? "Il video è in attivazione: puoi comunque scrivere il prompt…"
      : "Descrivi la scena, vestita, personaggio inventato…";
  }

  function renderPresets() {
    var box = $("presets");
    if (!box) return;
    box.textContent = "";
    PRESETS.forEach(function (item) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = item.t;
      b.addEventListener("click", function () {
        var inp = $("prompt");
        if (inp) { inp.value = item.p; inp.focus(); }
      });
      box.appendChild(b);
    });
  }

  function showImage(url, caption) {
    var stage = $("stage");
    if (!stage) return;
    stage.textContent = "";
    var img = document.createElement("img");
    img.src = url;
    img.alt = caption || "Immagine generata dallo studio";
    img.addEventListener("error", function () {
      setGuard("L'immagine non si è caricata. Riprova.", "bad");
    });
    stage.appendChild(img);
  }

  function showMessage(title, text) {
    var stage = $("stage");
    if (!stage) return;
    stage.textContent = "";
    var h = document.createElement("h4");
    h.textContent = title;
    var p = document.createElement("p");
    p.className = "muted";
    p.textContent = text;
    stage.appendChild(h);
    stage.appendChild(p);
  }

  async function sendPrompt(ev) {
    if (ev) ev.preventDefault();
    var inp = $("prompt");
    var btn = $("send");
    var text = inp ? inp.value.trim() : "";
    if (!text) { setGuard("Scrivi un prompt nella barra in basso.", "bad"); if (inp) inp.focus(); return; }
    if (btn) btn.disabled = true;
    setGuard(kind === "video" ? "Controllo il generatore video…" : "Genero l'immagine, può richiedere fino a un minuto…", "");
    showMessage("Attendi", kind === "video" ? "Verifico lo stato del video…" : "Sto generando…");
    try {
      var r = await fetch("/api/ov-studio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ prompt: text, kind: kind })
      });
      var data = await r.json().catch(function () { return {}; });
      if (data && data.status === "in_attivazione") {
        showMessage("Generatore video in attivazione", data.error || "Non c'è ancora un backend video disponibile.");
        setGuard("Video in attivazione: usa Immagine per generare ora.", "bad");
        return;
      }
      if (!r.ok || !data || !data.ok || !data.url) {
        setGuard((data && data.error) || "Generazione non riuscita.", "bad");
        showMessage("Non è uscito nulla", (data && data.error) || "Riprova tra poco.");
        return;
      }
      showImage(data.url, text);
      var engine = data.engine ? " Motore: " + data.engine + "." : "";
      setGuard("Pronta." + engine, "ok");
    } catch (e) {
      setGuard("Servizio non raggiungibile ora.", "bad");
      showMessage("Servizio non raggiungibile", "Controlla la connessione e riprova.");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function bind() {
    if (localStorage.getItem(GATE_KEY) === "1") showGate(false);
    else showGate(true);
    var ok = $("gateOk");
    if (ok) ok.addEventListener("click", function () {
      try { localStorage.setItem(GATE_KEY, "1"); } catch (e) {}
      showGate(false);
      var inp = $("prompt");
      if (inp) inp.focus();
    });
    renderPresets();
    var img = $("kindImg");
    var vid = $("kindVid");
    if (img) img.addEventListener("click", function () { setKind("image"); });
    if (vid) vid.addEventListener("click", function () { setKind("video"); });
    var form = $("promptForm");
    if (form) form.addEventListener("submit", sendPrompt);
    var inp = $("prompt");
    if (inp) inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendPrompt(e);
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
