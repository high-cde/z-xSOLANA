#!/bin/bash
# Velvet Shop · installazione sul VPS (eseguire come root dalla cartella estratta). © 2026 ZDOS1.3
# Crea il backup e /var/backups/shop-<ts>/rollback.sh prima di toccare qualsiasi cosa.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TS="$(date +%Y%m%d-%H%M%S)"
BK="/var/backups/shop-$TS"
mkdir -p "$BK"
echo "backup in $BK"
cp -a /etc/nginx/sites-available/ourvelvet.conf "$BK/ourvelvet.conf"
cp -a /var/www/ourvelvet/index.html "$BK/ourvelvet-index.html"
cp -a /var/www/ourvelvet/termini/index.html "$BK/ourvelvet-termini.html"
cp -a /var/www/ourvelvet/creator-admin/index.html "$BK/creator-admin-index.html"
mkdir -p "$BK/zdos-pay-lib" && cp -a /opt/zdos-pay/lib/. "$BK/zdos-pay-lib/"
if command -v sqlite3 >/dev/null; then sqlite3 /var/lib/zdos-pay/pay.db ".backup '$BK/pay.db'"; else cp -a /var/lib/zdos-pay/pay.db* "$BK/" ; fi
cat > "$BK/rollback.sh" <<RB
#!/bin/bash
# Rollback Velvet Shop ($TS): rimette nginx, home, termini, staff e zdos-pay come prima; ferma zdos-shop.
# I dati dello Shop (/var/lib/zdos-shop) e la config (/etc/zdos-shop) restano: cancellarli a mano solo se serve.
set -e
cp -a "$BK/ourvelvet.conf" /etc/nginx/sites-available/ourvelvet.conf
rm -f /etc/nginx/snippets/ov-shop.conf /etc/nginx/snippets/zdos-shop-admin-key.conf
nginx -t && systemctl reload nginx
cp -a "$BK/ourvelvet-index.html" /var/www/ourvelvet/index.html
cp -a "$BK/ourvelvet-termini.html" /var/www/ourvelvet/termini/index.html
cp -a "$BK/creator-admin-index.html" /var/www/ourvelvet/creator-admin/index.html
rm -rf /var/www/ourvelvet/shop /var/www/ourvelvet/creator-admin/shop /var/www/x-zdos-portal/current/pagamenti/esito
cp -a "$BK/zdos-pay-lib/." /opt/zdos-pay/lib/
systemctl restart zdos-pay
systemctl disable --now zdos-shop || true
echo "rollback completato (la tabella shop_pagamenti in pay.db resta, innocua; backup db: $BK/pay.db)"
RB
chmod 700 "$BK/rollback.sh"

# utente e cartelle
id zdosshop >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdosshop
install -d -m 0750 -o root -g zdosshop /etc/zdos-shop
[ -f /etc/zdos-shop/config.json ] || install -m 0640 -o root -g zdosshop "$SRC/deploy/config.example.json" /etc/zdos-shop/config.json
for s in admin.key dl.secret; do [ -f /etc/zdos-shop/$s ] || { umask 077; openssl rand -hex 32 > /etc/zdos-shop/$s; chown root:zdosshop /etc/zdos-shop/$s; chmod 0640 /etc/zdos-shop/$s; }; done
# chiave staff per nginx (letta solo da root)
umask 077; printf 'proxy_set_header X-Shop-Admin "%s";\n' "$(cat /etc/zdos-shop/admin.key)" > /etc/nginx/snippets/zdos-shop-admin-key.conf; chmod 600 /etc/nginx/snippets/zdos-shop-admin-key.conf; umask 022

# servizio
install -d -m 0755 /opt/zdos-shop /opt/zdos-shop/lib
install -m 0644 "$SRC/server/server.mjs" "$SRC/server/seed-demo.mjs" "$SRC/server/package.json" "$SRC/server/package-lock.json" /opt/zdos-shop/
install -m 0644 "$SRC"/server/lib/*.mjs /opt/zdos-shop/lib/
(cd /opt/zdos-shop && PATH=/opt/node22/bin:$PATH npm ci --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
install -m 0644 "$SRC/deploy/zdos-shop.service" /etc/systemd/system/zdos-shop.service
systemctl daemon-reload
systemctl enable --now zdos-shop
systemctl restart zdos-shop

# zdos-pay: sessioni Checkout interne per lo Shop
install -m 0644 "$SRC/zdos-pay/app.mjs" /opt/zdos-pay/lib/app.mjs
install -m 0644 "$SRC/zdos-pay/db.mjs" /opt/zdos-pay/lib/db.mjs
systemctl restart zdos-pay

# file statici
rm -rf /var/www/ourvelvet/shop.new && mkdir -p /var/www/ourvelvet/shop.new
cp -a "$SRC/web/." /var/www/ourvelvet/shop.new/ && rm -f /var/www/ourvelvet/shop.new/build.py
rm -rf /var/www/ourvelvet/shop && mv /var/www/ourvelvet/shop.new /var/www/ourvelvet/shop
chown -R www-data:www-data /var/www/ourvelvet/shop
install -d -o www-data -g www-data /var/www/ourvelvet/creator-admin/shop
install -m 0644 -o www-data -g www-data "$SRC"/admin/* /var/www/ourvelvet/creator-admin/shop/
install -d /var/www/x-zdos-portal/current/pagamenti/esito
install -m 0644 "$SRC"/x-zdos-esito/* /var/www/x-zdos-portal/current/pagamenti/esito/

# nginx
install -m 0644 "$SRC/deploy/ov-shop.conf" /etc/nginx/snippets/ov-shop.conf
grep -q "ov-shop.conf" /etc/nginx/sites-available/ourvelvet.conf || sed -i 's#^    include /etc/nginx/snippets/ov-creator-studio.conf;#&\n    include /etc/nginx/snippets/ov-shop.conf;  \# Velvet Shop (rollback: '"$BK"'/rollback.sh)#' /etc/nginx/sites-available/ourvelvet.conf
if nginx -t 2>&1; then systemctl reload nginx; else echo "nginx -t FALLITO: eseguo rollback"; bash "$BK/rollback.sh"; exit 1; fi
echo "OK $BK"
