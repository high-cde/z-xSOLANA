#!/usr/bin/env bash
# Installa zdos-pay + pagine di vendita + scheda ZDESK Pro + sezione verifica nel merito. Eseguire da root sulla VPS.
# Uso: install.sh <cartella-staging>
# Ogni modifica ha backup in /var/backups/zdos-pay/<ts>/ e rollback.sh. Non tocca htpasswd, ACCESS.txt, auth nginx, ne i file protetti di zdesk.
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
cp -a "$UNI" "$BK/x-zdos-unified"; cp -a "$OVO" "$BK/ourvelvet.online"; cp -a "$ZD/index.html" "$BK/zdesk-index.html"
echo "$MER_OLD" > "$BK/merito-release-prima.txt"
ls /etc/nginx/snippets > "$BK/snippets-prima.txt"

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
for f in zdos-pay-api.conf zdos-sales.conf zdos-sales-headers.conf; do install -m 644 "$ST/deploy/$f" /etc/nginx/snippets/$f; done
python3 - "$UNI" "$OVO" <<'PY'
import sys
uni, ovo = sys.argv[1], sys.argv[2]
def add(path, anchor, line):
    t = open(path).read()
    if line.strip() in t: return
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

echo "[5] merito: nuova release con la sezione di verifica"
REL="/var/www/merito/releases/${TS}-pay"
rm -rf "$REL"; cp -a "$MER_OLD" "$REL"
install -m 644 "$ST/merito/verifica.js" "$REL/verifica.js"
python3 - "$REL/index.html" "$ST/merito/section.html" <<'PY'
import sys
p, sec = sys.argv[1], open(sys.argv[2]).read()
t = open(p).read()
if 'id="verifica"' not in t:
    a = '<section id="classifica">'
    assert a in t
    t = t.replace(a, sec + a, 1)
    b = '<script src="/merito/merito.js?v=1"></script>'
    assert b in t
    t = t.replace(b, b + '\n<script src="/merito/verifica.js?v=1"></script>', 1)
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
# Rollback zdos-pay $TS. Ripristina nginx, zdesk index.html e merito; ferma il servizio. I dati in /var/lib/zdos-pay restano.
set -euo pipefail
cp -a "$BK/x-zdos-unified" "$UNI"
cp -a "$BK/ourvelvet.online" "$OVO"
cp -a "$BK/zdesk-index.html" "$ZD/index.html"; chown zdesk:zdesk "$ZD/index.html"
rm -f "$ZD/pro.js" "$ZD/pro.css"
ln -sfn "$MER_OLD" "$MER_CUR.new" && mv -T "$MER_CUR.new" "$MER_CUR"
nginx -t && systemctl reload nginx
systemctl disable --now zdos-pay 2>/dev/null || true
rm -f /etc/nginx/snippets/zdos-pay-api.conf /etc/nginx/snippets/zdos-sales.conf /etc/nginx/snippets/zdos-sales-headers.conf
echo "rollback completato (pagine in /var/www/zdos-sales e /opt/zdos-pay non cancellate)"
RB
chmod 755 "$BK/rollback.sh"

echo "[8] nginx -t, servizio, switch merito"
nginx -t
systemctl daemon-reload
systemctl enable zdos-pay >/dev/null 2>&1
systemctl restart zdos-pay
ln -sfn "$REL" "$MER_CUR.new" && mv -T "$MER_CUR.new" "$MER_CUR"
systemctl reload nginx
echo "ok: backup $BK"
