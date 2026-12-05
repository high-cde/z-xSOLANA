#!/usr/bin/env python3
"""Modifiche ai siti per «Accedi con X». Idempotente. Uso: edit_sites.py <root> (root = / sul server)."""
import re, sys, html, os
root = sys.argv[1] if len(sys.argv) > 1 else "/"
P = lambda p: os.path.join(root, p)
def rd(p): return open(P(p), encoding="utf-8").read()
def wr(p, s): open(P(p), "w", encoding="utf-8").write(s)
changed = []

# 1) menu dell'hub (dietro il logo) + etichetta dinamica
p = "var/www/x-zdos-portal/current/index.html"; s = rd(p)
if "/auth/x/" not in s:
    item = '      <a href="/auth/x/" id="xAuthItem" class="jup-item" onclick="toggleDrawer(false)"><span>𝕏 Accedi con X</span> <span>→</span></a>\n'
    anchor = '      <a href="/verifica/" class="jup-item" onclick="toggleDrawer(false)"><span>✍️ Verifica firma wallet</span> <span>→</span></a>\n'
    assert anchor in s; s = s.replace(anchor, anchor + item, 1)
    js = """    (function () {
      var it = document.getElementById('xAuthItem'); if (!it || !window.fetch) return;
      fetch('/auth/x/me', { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (m) {
        if (m && m.autenticato) it.firstElementChild.textContent = '𝕏 @' + m.username + ' · account';
      }).catch(function () {});
    })();
"""
    assert s.count("  </script>\n</body>") == 1
    s = s.replace("  </script>\n</body>", js + "  </script>\n</body>", 1); wr(p, s); changed.append(p)

# 2) menu delle pagine con site-nav.js
p = "var/www/x-zdos-portal/current/assets/hub/site-nav.js"; s = rd(p)
if "/auth/x/" not in s:
    a = '      { href: HOME + "/verifica/", label: "Verifica firma", match: "^/verifica/" },\n'
    assert a in s
    s = s.replace(a, a + '      { href: HOME + "/auth/x/", label: "Accedi con X", match: "^/auth/x/" },\n', 1); wr(p, s); changed.append(p)

# 3) privacy
p = "var/www/zdos-sales/legale/privacy/index.html"; s = rd(p)
if "Accesso con X" not in s:
    s = s.replace("Versione 1.1 · 5 dicembre 2026", "Versione 1.2 · 5 dicembre 2026", 1)
    bullet = ("<li><b>Accesso con X</b> (pagina <a href=\"/auth/x/\">Accedi con X</a>, facoltativo). Se scegli di accedere con il tuo account X, X ci comunica con il tuo consenso solo identificativo, username, nome e foto profilo (permessi di sola lettura <i>users.read</i> e <i>tweet.read</i>). "
              "Non pubblichiamo nulla a tuo nome e non accediamo ai messaggi. Il token di accesso viene usato una volta, poi revocato e non conservato. Conserviamo identificativo, username, nome, foto, data dell’ultimo accesso e, solo se lo richiedi, l’indirizzo del wallet che hai collegato firmando. "
              "Base giuridica: il tuo consenso e l’esecuzione del servizio richiesto. Puoi uscire e scollegare il wallet dalla pagina, chiedere la cancellazione dei dati al contatto indicato sopra e revocare l’app dalle impostazioni di X. ZDOS1.3 non è affiliata a X Corp.</li>\n")
    a = "<li><b>Dati tecnici.</b>"; assert a in s
    s = s.replace(a, bullet + a, 1)
    c = "Usiamo solo strumenti tecnici necessari al funzionamento. Non usiamo cookie di profilazione su queste pagine."
    assert c in s
    s = s.replace(c, c + " Chi accede con X riceve un cookie di sessione tecnico (<code>zdos_x</code>, valido 7 giorni sui siti x-zdos.it e sottodomini) e, durante l’accesso, un cookie temporaneo di 10 minuti; chi accede con il wallet riceve il cookie <code>zdos_firma</code> (24 ore).", 1)
    wr(p, s); changed.append(p)

# 4) meta OG / X card dove mancano
IMG = "https://x-zdos.it/og.png"
PAGES = {
 "var/www/zdos-sales/servizi/index.html": "https://x-zdos.it/servizi/",
 "var/www/zdos-sales/xcloud/prezzi/index.html": "https://x-zdos.it/xcloud/prezzi/",
 "var/www/zdos-sales/legale/index.html": "https://x-zdos.it/legale/",
 "var/www/zdos-sales/legale/privacy/index.html": "https://x-zdos.it/legale/privacy/",
 "var/www/zdos-sales/legale/termini/index.html": "https://x-zdos.it/legale/termini/",
 "var/www/zdos-sales/legale/rimborsi/index.html": "https://x-zdos.it/legale/rimborsi/",
 "var/www/zdos-sales/merito/verifica/index.html": "https://x-zdos.it/merito/verifica/",
 "var/www/zdos-app/index.html": "https://x-zdos.it/app/",
 "var/www/zdos-viaggi/index.html": "https://x-zdos.it/viaggi/",
 "var/www/ecosistema/current/index.html": "https://x-zdos.it/ecosistema/",
 "var/www/firma/verifica/index.html": "https://x-zdos.it/verifica/",
 "var/www/zlang-launcher/index.html": "https://x-zdos.it/launcher/",
 "var/www/zlang-launcher/promo/index.html": "https://x-zdos.it/launcher/promo/",
 "var/www/lsd-trasparenza/index.html": "https://x-zdos.it/lsd-trasparenza/",
 "var/www/lsd-liquidita/index.html": "https://x-zdos.it/lsd-liquidita/",
 "var/www/lsd-revoca/index.html": "https://x-zdos.it/lsd-revoca/",
 "opt/zdesk/public/index.html": "https://zdesk.x-zdos.it/",
}
def attr(v): return html.escape(v, quote=True)
for p, url in PAGES.items():
    s = rd(p)
    t = re.search(r"<title>(.*?)</title>", s, re.S); title = html.unescape(t.group(1).strip()) if t else "X-ZDOS"
    d = re.search(r'<meta\s+name="description"\s+content="([^"]*)"', s); desc = html.unescape(d.group(1)) if d else "ZDOS1.3 · hub Solana non-custodial."
    def has(key): return re.search(r'<meta\s+(?:property|name)="%s"' % re.escape(key), s) is not None
    want = [("property","og:type","website"),("property","og:site_name","X-ZDOS"),("property","og:title",title),("property","og:description",desc),("property","og:url",url),("property","og:image",IMG),
            ("name","twitter:card","summary_large_image"),("name","twitter:site","@ZDOS_Core"),("name","twitter:title",title),("name","twitter:description",desc),("name","twitter:image",IMG)]
    add = "".join('<meta %s="%s" content="%s">\n' % (k, n, attr(v)) for k, n, v in want if not has(n))
    if add:
        assert "</head>" in s
        s = s.replace("</head>", add + "</head>", 1); wr(p, s); changed.append(p)

# 5) ZDESK: pulsante nell'area di accesso (overlay, nessun file core)
p = "opt/zdesk/public/index.html"; s = rd(p)
if "overlays/x-login.js" not in s:
    a = '<script src="/firma/firma.js"></script>'; assert a in s
    s = s.replace(a, a + '\n  <script src="/overlays/x-login.js" defer></script>', 1); wr(p, s); changed.append(p)
print("\n".join(sorted(set(changed))) or "nessuna modifica")
