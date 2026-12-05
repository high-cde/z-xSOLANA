#!/bin/bash
# ZTag Pay · installazione sul VPS (root, dalla cartella ztag-pay estratta). © 2026 ZDOS1.3
# Backup e /var/backups/ztag-<ts>/rollback.sh prima di toccare qualsiasi cosa. Solo nginx -t + systemctl.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TS="$(date +%Y%m%d-%H%M%S)"
BK="/var/backups/ztag-$TS"
mkdir -p "$BK"; chmod 700 "$BK"
echo "backup in $BK"
cp -a /etc/nginx/sites-available/x-zdos.conf "$BK/x-zdos.conf"
cp -a /var/www/x-zdos-portal/current/assets/hub/site-nav.js "$BK/site-nav.js"
cp -a /var/www/zdos-sales/legale/termini/index.html "$BK/legale-termini.html"
cp -a /var/www/zdos-sales/legale/privacy/index.html "$BK/legale-privacy.html"
cat > "$BK/rollback.sh" <<RB
#!/bin/bash
# Rollback ZTag Pay ($TS): rimette nginx, menu e pagine legali come prima; ferma zdos-ztag; toglie le pagine /pay/tag/.
# I dati (/var/lib/zdos-ztag) e la config (/etc/zdos-ztag) restano: cancellarli a mano solo se serve.
set -e
cp -a "$BK/x-zdos.conf" /etc/nginx/sites-available/x-zdos.conf
rm -f /etc/nginx/snippets/ztag.conf /etc/nginx/snippets/ztag-headers.conf /etc/nginx/conf.d/ztag-limit.conf
nginx -t && systemctl reload nginx
cp -a "$BK/site-nav.js" /var/www/x-zdos-portal/current/assets/hub/site-nav.js
cp -a "$BK/legale-termini.html" /var/www/zdos-sales/legale/termini/index.html
cp -a "$BK/legale-privacy.html" /var/www/zdos-sales/legale/privacy/index.html
systemctl disable --now zdos-ztag || true
rm -rf /var/www/zdos-ztag
echo "rollback ZTag Pay completato"
RB
chmod 700 "$BK/rollback.sh"

# utente, config, dati
id zdosztag >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdosztag
install -d -m 0750 -o root -g zdosztag /etc/zdos-ztag
[ -f /etc/zdos-ztag/config.json ] || install -m 0640 -o root -g zdosztag "$SRC/deploy/config.example.json" /etc/zdos-ztag/config.json
[ -f /etc/zdos-ztag/salt ] || { umask 077; openssl rand -hex 32 > /etc/zdos-ztag/salt; chown root:zdosztag /etc/zdos-ztag/salt; chmod 0640 /etc/zdos-ztag/salt; umask 022; }

# servizio
install -d -m 0755 /opt/zdos-ztag /opt/zdos-ztag/lib
install -m 0644 "$SRC/server/server.mjs" "$SRC/server/admin.mjs" "$SRC/server/package.json" "$SRC/server/package-lock.json" /opt/zdos-ztag/
install -m 0644 "$SRC"/server/lib/*.mjs /opt/zdos-ztag/lib/
(cd /opt/zdos-ztag && PATH=/opt/node22/bin:$PATH npm ci --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
install -m 0644 "$SRC/deploy/zdos-ztag.service" /etc/systemd/system/zdos-ztag.service
systemctl daemon-reload
systemctl enable zdos-ztag >/dev/null 2>&1
systemctl restart zdos-ztag

# pagine statiche (solo i file generati, niente sorgenti)
rm -rf /var/www/zdos-ztag.new && mkdir -p /var/www/zdos-ztag.new/termini
install -m 0644 "$SRC"/web/*.html "$SRC"/web/*.js "$SRC"/web/*.css /var/www/zdos-ztag.new/
install -m 0644 "$SRC"/web/termini/index.html /var/www/zdos-ztag.new/termini/
rm -rf /var/www/zdos-ztag && mv /var/www/zdos-ztag.new /var/www/zdos-ztag
chown -R www-data:www-data /var/www/zdos-ztag

# menu del logo e pagine legali (aggiunte idempotenti)
python3 "$SRC/deploy/patch-hub.py"

# nginx
install -m 0644 "$SRC/deploy/ztag-limit.conf" /etc/nginx/conf.d/ztag-limit.conf
install -m 0644 "$SRC/deploy/ztag-headers.conf" /etc/nginx/snippets/ztag-headers.conf
install -m 0644 "$SRC/deploy/ztag.conf" /etc/nginx/snippets/ztag.conf
grep -q "snippets/ztag.conf" /etc/nginx/sites-available/x-zdos.conf || sed -i 's#^    include /etc/nginx/snippets/zdos-viaggi.conf;.*#&\n    include /etc/nginx/snippets/ztag.conf;  \# ZTag Pay (rollback: '"$BK"'/rollback.sh)#' /etc/nginx/sites-available/x-zdos.conf
grep -q "snippets/ztag.conf" /etc/nginx/sites-available/x-zdos.conf || { echo "include non inserito: rollback"; bash "$BK/rollback.sh"; exit 1; }
if nginx -t 2>&1; then systemctl reload nginx; else echo "nginx -t FALLITO: eseguo rollback"; bash "$BK/rollback.sh"; exit 1; fi
sleep 1; curl -fsS http://127.0.0.1:8947/api/tag/health && echo
echo "OK $BK"
