#!/usr/bin/env bash
# Installa/aggiorna zdos-pay + pagine di vendita + scheda ZDESK Pro.
# Verifica carta/IBAN solo su https://x-zdos.it/merito/verifica/; su ourvelvet.online/merito/ resta un link.
# Uso: install.sh <cartella-staging>
# Backup in /var/backups/zdos-pay/<ts>/ e rollback.sh. Non tocca htpasswd, ACCESS.txt, auth nginx, né i file protetti di zdesk.
# Non modifica links.json se già presente (active resta com'è).
set -euo pipefail
ST="${1:?cartella staging}"
TS="$(date +%Y%m%d-%H%M)"
BK="/var/backups/zdos-pay/$TS"
mkdir -p "$BK"
UNI=/etc/nginx/sites-enabled/x-zdos-unified
OVO=/etc/nginx/sites-enabled/ourvelvet.online
ZD=/opt/zdesk/public
MER_CUR=/var/www/merito/current
MER_OLD="$(readlink -f "$MER_CUR")"
echo "[1] backup in $BK"
cp -a "$UNI" "$BK/x-zdos-unified"
cp -a "$OVO" "$BK/ourvelvet.online"
cp -a "$ZD/index.html" "$BK/zdesk-index.html"
[ -e "$ZD/pro.js" ] && cp -a "$ZD/pro.js" "$BK/zdesk-pro.js" || true
[ -e "$ZD/pro.css" ] && cp -a "$ZD/pro.css" "$BK/zdesk-pro.css" || true
echo "$MER_OLD" > "$BK/merito-release-prima.txt"
ls /etc/nginx/snippets > "$BK/snippets-prima.txt"
for f in zdos-pay-api.conf zdos-sales.conf zdos-sales-headers.conf zdos-sales-no-overlay.conf; do
  [ -e /etc/nginx/snippets/$f ] && cp -a /etc/nginx/snippets/$f "$BK/$f" || true
done
if [ -d /var/www/zdos-sales ]; then cp -a /var/www/zdos-sales "$BK/zdos-sales"; fi
if [ -d /opt/zdos-pay ]; then cp -a /opt/zdos-pay "$BK/opt-zdos-pay"; fi
# non copiare chiavi; solo i nomi dei file presenti
ls -l /etc/zdos-pay > "$BK/etc-zdos-pay-ls.txt" 2>/dev/null || true

echo "[2] utente di sistema, cartelle"
id zdospay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdospay
install -d -m 755 /opt/zdos-pay/lib
install -m 644 "$ST/server/server.mjs" /opt/zdos-pay/server.mjs
install -m 644 "$ST/server/lib/"*.mjs /opt/zdos-pay/lib/
install -m 644 "$ST/deploy/zdos-pay-ctl.mjs" /opt/zdos-pay/zdos-pay-ctl.mjs
printf '#!/bin/sh\nexec /usr/bin/node --disable-warning=ExperimentalWarning /opt/zdos-pay/zdos-pay-ctl.mjs "$@"\n' > /usr/local/sbin/zdos-pay-ctl; chmod 755 /usr/local/sbin/zdos-pay-ctl
install -d -m 750 -o root -g zdospay /etc/zdos-pay
[ -e /etc/zdos-pay/links.json ] || install -m 640 -o root -g zdospay "$ST/deploy/links.json.initial" /etc/zdos-pay/links.json
install -m 644 "$ST/deploy/KEY.FORMAT" /etc/zdos-pay/KEY.FORMAT
install -m 644 "$ST/deploy/zdos-pay.service" /etc/systemd/system/zdos-pay.service

echo "[3] pagine di vendita"
install -d -m 755 /var/www/zdos-sales
cp -a "$ST/sales/out/." /var/www/zdos-sales/
install -d -m 755 /var/www/zdos-sales/assets
install -m 644 "$ST/sales/assets/"* /var/www/zdos-sales/assets/
chown -R www-data:www-data /var/www/zdos-sales

echo "[4] nginx"
for f in zdos-pay-api.conf zdos-sales.conf zdos-sales-headers.conf zdos-sales-no-overlay.conf; do
  install -m 644 "$ST/deploy/$f" /etc/nginx/snippets/$f
done
python3 - "$UNI" "$OVO" <<'PY'
import sys
uni, ovo = sys.argv[1], sys.argv[2]
def add(path, anchor, line):
    t = open(path).read()
    key = line.strip().split(";")[0].strip()
    if any(l.strip().startswith(key) for l in t.split("\n")): return
    out, done = [], False
    for l in t.split("\n"):
        out.append(l)
        if not done and anchor in l and l.strip().startswith("include"):
            out.append(line); done = True
    if not done: raise SystemExit("ancora non trovata in " + path)
    open(path, "w").write("\n".join(out))
add(uni, "snippets/zdos-launcher.conf", "    include /etc/nginx/snippets/zdos-sales.conf;  # pagine di vendita + API pagamenti ZDOS1.3 (rollback: /var/backups/zdos-pay/ULTIMO/rollback.sh)")
add(ovo, "snippets/zdos-legal.conf", "    include /etc/nginx/snippets/zdos-pay-api.conf;  # API verifica metodo di pagamento per la pagina merito (rollback: /var/backups/zdos-pay/ULTIMO/rollback.sh)")
PY
sed -i "s#/var/backups/zdos-pay/ULTIMO/#/var/backups/zdos-pay/$TS/#" "$UNI" "$OVO"

echo "[5] merito ourvelvet: solo un link alla verifica su x-zdos.it (niente JS Stripe)"
REL="/var/www/merito/releases/${TS}-pay"
rm -rf "$REL"; cp -a "$MER_OLD" "$REL"
rm -f "$REL/verifica.js"
python3 - "$REL/index.html" "$ST/merito/section.html" <<'PY'
import sys, re
p, sec = sys.argv[1], open(sys.argv[2]).read().rstrip() + "\n"
t = open(p).read()
t = re.sub(r'\n?<script src="/merito/verifica\.js[^"]*"></script>', "", t)
if re.search(r'<section id="verifica">', t):
    t, n = re.subn(r'<section id="verifica">[\s\S]*?</section>\s*', sec, t, count=1)
    if n != 1: raise SystemExit("sezione verifica non sostituita")
else:
    a = '<section id="classifica">'
    if a not in t: raise SystemExit("ancora classifica non trovata")
    t = t.replace(a, sec + a, 1)
open(p, "w").write(t)
PY
chown -R www-data:www-data "$REL"

echo "[6] zdesk: scheda Pro (overlay su index.html; non tocca i file protetti)"
install -m 644 -o zdesk -g zdesk "$ST/zdesk/pro.js" "$ZD/pro.js"
install -m 644 -o zdesk -g zdesk "$ST/zdesk/pro.css" "$ZD/pro.css"
python3 - "$ZD/index.html" <<'PY'
import sys
p = sys.argv[1]; t = open(p).read()
if 'data-tab="pro"' in t: raise SystemExit(0)
def rep(a, b):
    global t
    assert a in t, a
    t = t.replace(a, b, 1)
rep('<link rel="stylesheet" href="app.css"/>', '<link rel="stylesheet" href="app.css"/>\n  <link rel="stylesheet" href="pro.css"/>')
rep('<button type="button" data-tab="aibrief"><span class="ico" aria-hidden="true">✦</span>Brief IA</button>',
    '<button type="button" data-tab="aibrief"><span class="ico" aria-hidden="true">✦</span>Brief IA</button>\n      <button type="button" data-tab="pro"><span class="ico" aria-hidden="true">✧</span>Pro</button>')
rep('    <section class="view" data-view="copytrader">',
    '    <section class="view" data-view="pro">\n      <div id="pro-board" data-ready="0"></div>\n    </section>\n    <section class="view" data-view="copytrader">')
rep('<script src="app.js"></script>', '<script>window.ZPRO_START = new URLSearchParams(location.search).get("tab");</script>\n  <script src="app.js"></script>')
rep('<script src="aibrief.js"></script>', '<script src="aibrief.js"></script>\n<script src="pro.js"></script>')
open(p, "w").write(t)
PY
chown zdesk:zdesk "$ZD/index.html"

echo "[7] rollback"
cat > "$BK/rollback.sh" <<RB
#!/usr/bin/env bash
# Rollback zdos-pay $TS. Ripristina nginx, pagine di vendita, zdesk overlay, merito e /opt/zdos-pay.
# Non tocca le chiavi in /etc/zdos-pay né links.json. I dati in /var/lib/zdos-pay restano.
set -euo pipefail
cp -a "$BK/x-zdos-unified" "$UNI"
cp -a "$BK/ourvelvet.online" "$OVO"
cp -a "$BK/zdesk-index.html" "$ZD/index.html"; chown zdesk:zdesk "$ZD/index.html"
if [ -e "$BK/zdesk-pro.js" ]; then cp -a "$BK/zdesk-pro.js" "$ZD/pro.js"; chown zdesk:zdesk "$ZD/pro.js"; else rm -f "$ZD/pro.js"; fi
if [ -e "$BK/zdesk-pro.css" ]; then cp -a "$BK/zdesk-pro.css" "$ZD/pro.css"; chown zdesk:zdesk "$ZD/pro.css"; else rm -f "$ZD/pro.css"; fi
if [ -d "$BK/opt-zdos-pay" ]; then rm -rf /opt/zdos-pay; cp -a "$BK/opt-zdos-pay" /opt/zdos-pay; fi
if [ -d "$BK/zdos-sales" ]; then rm -rf /var/www/zdos-sales; cp -a "$BK/zdos-sales" /var/www/zdos-sales; chown -R www-data:www-data /var/www/zdos-sales; fi
for f in zdos-pay-api.conf zdos-sales.conf zdos-sales-headers.conf zdos-sales-no-overlay.conf; do
  if [ -e "$BK/\$f" ]; then cp -a "$BK/\$f" /etc/nginx/snippets/\$f
  else rm -f /etc/nginx/snippets/\$f
  fi
done
ln -sfn "$MER_OLD" "$MER_CUR.new" && mv -T "$MER_CUR.new" "$MER_CUR"
nginx -t && systemctl reload nginx
systemctl daemon-reload
systemctl restart zdos-pay
echo "rollback completato: ripristinato lo stato precedente a $TS (backup $BK)"
RB
chmod 755 "$BK/rollback.sh"

echo "[8] nginx -t, servizio, switch merito"
nginx -t
systemctl daemon-reload
systemctl enable zdos-pay >/dev/null 2>&1
systemctl restart zdos-pay
ln -sfn "$REL" "$MER_CUR.new" && mv -T "$MER_CUR.new" "$MER_CUR"
systemctl reload nginx
# conferma che l'interruttore pagamenti non è stato toccato
python3 - <<'PY'
import json
d=json.load(open("/etc/zdos-pay/links.json"))
assert d.get("active") is False, "active non è false: interrompere"
print("links.json active=false (invariato)")
PY
echo "ok: backup $BK"
