#!/bin/bash
# Premi OurVelvet · installazione sul VPS (come root, dalla cartella ourvelvet-premi). © 2026 ZDOS1.3
# Backup + rollback prima di toccare qualsiasi cosa. NON modifica htpasswd-velvet-staff, ACCESS.txt, zdos-grok2, ZDESK, ztag, xcloud.
# Modalità ANTEPRIMA: nessun premio viene erogato. Nessun account fornitore, nessuna chiave fornitore.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TS="$(date +%Y%m%d-%H%M%S)"
BK="/var/backups/premi-$TS"
mkdir -p "$BK"
echo "backup in $BK"
cp -a /etc/nginx/sites-available/ourvelvet.conf "$BK/ourvelvet.conf"
cp -a /var/www/ourvelvet/creator-admin/index.html "$BK/creator-admin-index.html"
cat > "$BK/rollback.sh" <<RB
#!/bin/bash
# Rollback Premi ($TS): toglie nginx, pagina, tab staff e ferma zdos-premi.
# Dati (/var/lib/zdos-premi) e config (/etc/zdos-premi) restano: cancellarli a mano solo se serve.
set -e
cp -a "$BK/ourvelvet.conf" /etc/nginx/sites-available/ourvelvet.conf
rm -f /etc/nginx/snippets/ov-premi.conf /etc/nginx/snippets/zdos-premi-admin-key.conf
nginx -t && systemctl reload nginx
cp -a "$BK/creator-admin-index.html" /var/www/ourvelvet/creator-admin/index.html
rm -rf /var/www/ourvelvet/premi /var/www/ourvelvet/creator-admin/premi
systemctl disable --now zdos-premi || true
echo "rollback completato"
RB
chmod 700 "$BK/rollback.sh"

id zdospremi >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdospremi
install -d -m 0750 -o root -g zdospremi /etc/zdos-premi
[ -f /etc/zdos-premi/config.json ] || install -m 0640 -o root -g zdospremi "$SRC/deploy/config.example.json" /etc/zdos-premi/config.json
[ -f /etc/zdos-premi/admin.key ] || { umask 077; openssl rand -hex 32 > /etc/zdos-premi/admin.key; chown root:zdospremi /etc/zdos-premi/admin.key; chmod 0640 /etc/zdos-premi/admin.key; umask 022; }
# chiave staff per nginx (letta solo da root); mai stampata
( umask 077; printf 'proxy_set_header X-Premi-Admin "%s";\n' "$(cat /etc/zdos-premi/admin.key)" > /etc/nginx/snippets/zdos-premi-admin-key.conf; chmod 600 /etc/nginx/snippets/zdos-premi-admin-key.conf )

install -d -m 0755 /opt/zdos-premi /opt/zdos-premi/lib
install -m 0644 "$SRC/server/server.mjs" "$SRC/server/package.json" /opt/zdos-premi/
install -m 0644 "$SRC"/server/lib/*.mjs /opt/zdos-premi/lib/
install -m 0644 "$SRC/deploy/zdos-premi.service" /etc/systemd/system/zdos-premi.service
systemctl daemon-reload
systemctl enable --now zdos-premi
systemctl restart zdos-premi

rm -rf /var/www/ourvelvet/premi.new && mkdir -p /var/www/ourvelvet/premi.new
cp -a "$SRC/web/." /var/www/ourvelvet/premi.new/
rm -rf /var/www/ourvelvet/premi && mv /var/www/ourvelvet/premi.new /var/www/ourvelvet/premi
chown -R www-data:www-data /var/www/ourvelvet/premi
install -d -o www-data -g www-data /var/www/ourvelvet/creator-admin/premi
install -m 0644 -o www-data -g www-data "$SRC"/admin/* /var/www/ourvelvet/creator-admin/premi/
# link nella pagina staff (una volta sola)
grep -q 'href="premi/"' /var/www/ourvelvet/creator-admin/index.html || sed -i 's#<a class="btn" href="shop/">Shop ↗</a>#&<a class="btn" href="premi/">Premi ↗</a>#' /var/www/ourvelvet/creator-admin/index.html

install -m 0644 "$SRC/deploy/ov-premi.conf" /etc/nginx/snippets/ov-premi.conf
grep -q "ov-premi.conf" /etc/nginx/sites-available/ourvelvet.conf || sed -i 's#^    include /etc/nginx/snippets/ov-shop.conf;.*#&\n    include /etc/nginx/snippets/ov-premi.conf;  \# Premi (rollback: '"$BK"'/rollback.sh)#' /etc/nginx/sites-available/ourvelvet.conf
if nginx -t 2>&1; then systemctl reload nginx; else echo "nginx -t FALLITO: eseguo rollback"; bash "$BK/rollback.sh"; exit 1; fi
echo "OK $BK"
