// xCLOUD — pagina pubblica di un modulo. Nessun cookie, nessun tracciamento.
(function () {
  var L = (navigator.language || "it").slice(0, 2) === "it" ? "it" : "en";
  var T = { it: { req: "obbligatorio", send: "Invia", sending: "Invio…", nf: "Modulo non trovato o chiuso.", note: "Le risposte vengono cifrate appena arrivano: solo chi gestisce il workspace può leggerle.", by: "Modulo creato con xCLOUD by ZDOS", priv: "Privacy", choose: "Scegli…" },
            en: { req: "required", send: "Send", sending: "Sending…", nf: "Form not found or closed.", note: "Responses are encrypted on arrival: only the workspace managers can read them.", by: "Form made with xCLOUD by ZDOS", priv: "Privacy", choose: "Choose…" } }[L];
  document.documentElement.lang = L;
  function h(tag, attrs) { var el = document.createElement(tag); for (var k in attrs || {}) { var v = attrs[k]; if (v == null || v === false) continue; if (k === "text") el.textContent = v; else el.setAttribute(k, v === true ? "" : v); } for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); } return el; }
  var box = document.getElementById("box");
  var id = new URLSearchParams(location.search).get("f") || "";
  if (!/^f_[\w-]+$/.test(id)) { box.textContent = T.nf; return; }
  fetch("/xcloud/api/f/" + id).then(function (r) { return r.json(); }).then(function (j) {
    box.textContent = "";
    if (!j.ok) { box.append(h("p", null, T.nf)); return; }
    var f = j.form;
    var form = h("form", { class: "xc-stack", novalidate: true });
    box.append(h("h1", null, f.title), f.intro ? h("p", { class: "xc-lead" }, f.intro) : null, form);
    f.fields.forEach(function (x) {
      var inp;
      if (x.type === "textarea") inp = h("textarea", { class: "xc-in", name: x.name, rows: 4, maxlength: 4000, required: !!x.required });
      else if (x.type === "select") { inp = h("select", { class: "xc-in", name: x.name, required: !!x.required }, h("option", { value: "" }, T.choose)); (x.options || []).forEach(function (o) { inp.append(h("option", { value: o }, o)); }); }
      else inp = h("input", { class: "xc-in", name: x.name, type: x.type, maxlength: 300, required: !!x.required, autocomplete: x.type === "email" ? "email" : "off" });
      form.append(h("label", { class: "xc-field" }, h("span", null, x.label + (x.required ? " *" : "")), inp));
    });
    var hp = h("input", { name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", style: "position:absolute;left:-5000px;height:0;width:0;opacity:0" });
    form.append(hp);
    var st = h("p", { class: "xc-small", role: "status" });
    var btn = h("button", { class: "xc-btn pri wide", type: "submit" }, T.send);
    form.append(btn, st, h("p", { class: "xc-small" }, T.note), h("p", { class: "xc-small" }, T.by, " · ", h("a", { href: "/legale/privacy/" }, T.priv)));
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var vals = {}; f.fields.forEach(function (x) { vals[x.name] = form.elements[x.name].value; });
      btn.disabled = true; st.textContent = T.sending; st.className = "xc-small";
      fetch("/xcloud/api/f/" + id, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: vals, website: hp.value }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          if (!r.ok) { st.textContent = r.errore || "Errore"; st.className = "xc-small err"; btn.disabled = false; return; }
          box.textContent = ""; box.append(h("h1", null, "✓"), h("p", { class: "xc-lead" }, r.thanks || f.thanks || "OK"));
        }).catch(function () { st.textContent = "Errore di rete"; st.className = "xc-small err"; btn.disabled = false; });
    });
  }).catch(function () { box.textContent = T.nf; });
})();
