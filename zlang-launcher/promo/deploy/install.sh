#!/bin/bash
# Installa zdos-promo, pagine /launcher/promo/, link in home e footer ZDESK. Non tocca auth/htpasswd/ACCESS né i js core di zdesk.
set -euo pipefail
TS=$(date +%Y%m%d-%H%M)
B=/var/backups/promo/$TS
SRC=${1:-/tmp/zdos-promo-pack}
mkdir -p "$B"

# backup
cp -a /etc/nginx/sites-enabled/x-zdos-unified "$B/x-zdos-unified"
cp -a /etc/nginx/snippets/zdos-launcher.conf "$B/zdos-launcher.conf" 2>/dev/null || true
if [ -d /var/www/zlang-launcher ]; then tar -C /var/www/zlang-launcher -czf "$B/zlang-launcher.tgz" .; fi
cp -a /var/www/x-zdos-portal/current/index.html "$B/portal-index.html"
cp -a /var/www/x-zdos-portal/current/assets/hub/site-nav.js "$B/site-nav.js"
cp -a /opt/zdesk/public/index.html "$B/zdesk-index.html"
if [ -d /opt/zdesk/public/overlays ]; then tar -C /opt/zdesk/public/overlays -czf "$B/zdesk-overlays.tgz" .; fi
id zdospromo >/dev/null 2>&1 || useradd --system --home /var/lib/zdos-promo --shell /usr/sbin/nologin zdospromo
mkdir -p /var/lib/zdos-promo /etc/zdos-promo /opt/zdos-promo
if [ ! -f /etc/zdos-promo/click.salt ]; then umask 077; head -c 32 /dev/urandom > /etc/zdos-promo/click.salt; fi
cp -a "$SRC/deploy/config.json" /etc/zdos-promo/config.json
chown root:zdospromo /etc/zdos-promo /etc/zdos-promo/config.json /etc/zdos-promo/click.salt
chmod 750 /etc/zdos-promo
chmod 640 /etc/zdos-promo/config.json /etc/zdos-promo/click.salt
chown zdospromo:zdospromo /var/lib/zdos-promo
chmod 700 /var/lib/zdos-promo
cp -a "$SRC/server/server.mjs" /opt/zdos-promo/server.mjs
cp -a "$SRC/deploy/zdos-promo.service" /etc/systemd/system/zdos-promo.service
chown -R root:root /opt/zdos-promo
chmod 755 /opt/zdos-promo /opt/zdos-promo/server.mjs

# static pages
umask 022
mkdir -p /var/www/zlang-launcher/promo/regole
cp -a "$SRC/site/index.html" "$SRC/site/promo.js" "$SRC/site/widget.js" /var/www/zlang-launcher/promo/
cp -a "$SRC/site/regole/index.html" /var/www/zlang-launcher/promo/regole/
chmod 755 /var/www/zlang-launcher/promo /var/www/zlang-launcher/promo/regole
chmod 644 /var/www/zlang-launcher/promo/index.html /var/www/zlang-launcher/promo/promo.js /var/www/zlang-launcher/promo/widget.js /var/www/zlang-launcher/promo/regole/index.html
chown -R root:root /var/www/zlang-launcher/promo
# launcher index (tabs + hook + footer) already in pack/site-launcher
if [ -f "$SRC/site-launcher-index.html" ]; then
  cp -a "$SRC/site-launcher-index.html" /var/www/zlang-launcher/index.html
fi

# nginx snippet + include (once)
cp -a "$SRC/deploy/zdos-promo.conf" /etc/nginx/snippets/zdos-promo.conf
# stamp the backup path in the snippet comment
sed -i "s#__TS__#$TS#g" /etc/nginx/snippets/zdos-promo.conf
if ! grep -q 'snippets/zdos-promo.conf' /etc/nginx/sites-enabled/x-zdos-unified; then
  # insert after launcher include
  sed -i '/include \/etc\/nginx\/snippets\/zdos-launcher.conf;/a\    include /etc/nginx/snippets/zdos-promo.conf;  # spazi promo 24h (rollback: '"$B"'/rollback.sh)' /etc/nginx/sites-enabled/x-zdos-unified
fi

# home
cp -a "$SRC/deploy/site-nav.js" /var/www/x-zdos-portal/current/assets/hub/site-nav.js
python3 - <<'PY'
from pathlib import Path
p = Path("/var/www/x-zdos-portal/current/index.html")
t = p.read_text()
old_ns = '''<li><a href="https://x-zdos.it/">Home</a></li><li><a href="https://x-zdos.it/defi/">DeFi</a></li><li><a href="https://x-zdos.it/verifica/">Verifica firma</a></li><li><a href="https://x-zdos.it/servizi/">Servizi</a></li><li><a href="https://x-zdos.it/merito/verifica/">Verifica metodo</a></li><li><a href="https://x-zdos.it/legale/termini/">Termini</a></li><li><a href="https://x-zdos.it/ide/">IDE</a></li><li><a href="https://x-zdos.it/dev/">Dev</a></li><li><a href="https://x-zdos.it/rete/">Rete zDOS</a></li><li><a href="https://x-zdos.it/home-completa.html">Home completa</a></li>'''
new_ns = '''<li><a href="https://x-zdos.it/">Home</a></li><li><a href="https://x-zdos.it/launcher/">ZLang Launcher</a></li><li><a href="https://x-zdos.it/launcher/#hub">Hub Solana</a></li><li><a href="https://x-zdos.it/launcher/promo/">Lancio e promo</a></li><li><a href="https://x-zdos.it/app/">App L$D</a></li><li><a href="https://x-zdos.it/defi/">DeFi</a></li><li><a href="https://x-zdos.it/servizi/">Servizi</a></li><li><a href="https://x-zdos.it/xcloud/prezzi/">xCLOUD prezzi</a></li><li><a href="https://zdesk.x-zdos.it/?tab=pro">ZDESK Pro</a></li><li><a href="https://x-zdos.it/merito/verifica/">Verifica metodo</a></li><li><a href="https://x-zdos.it/gioco/">Gioco merito</a></li><li><a href="https://x-zdos.it/verifica/">Verifica firma</a></li><li><a href="https://x-zdos.it/legale/termini/">Termini</a></li><li><a href="https://x-zdos.it/legale/privacy/">Privacy</a></li><li><a href="https://x-zdos.it/legale/rimborsi/">Rimborsi</a></li><li><a href="https://x-zdos.it/ide/">IDE</a></li><li><a href="https://x-zdos.it/dev/">Dev</a></li><li><a href="https://x-zdos.it/rete/">Rete zDOS</a></li><li><a href="https://x-zdos.it/home-completa.html">Home completa</a></li>'''
if old_ns in t:
    t = t.replace(old_ns, new_ns, 1)
if 'id="promo-evidenza"' not in t:
    t = t.replace('\n    <a class="zl" href="/defi/">', '\n    <div id="promo-evidenza" data-promo="home"></div>\n    <a class="zl" href="/defi/">', 1)
t = t.replace('site-nav.js?v=20261128pay', 'site-nav.js?v=20261129promo')
if 'promo/widget.js' not in t:
    t = t.replace('<script src="/ov-agents/ov-ambient.js?v=2" defer></script>\n</body>',
                  '<script src="/ov-agents/ov-ambient.js?v=2" defer></script>\n<script src="/launcher/promo/widget.js?v=1" defer></script>\n</body>')
p.write_text(t)
print("home live patched")
PY

# zdesk overlay only (do not replace core js)
mkdir -p /opt/zdesk/public/overlays
cp -a "$SRC/site/widget.js" /opt/zdesk/public/overlays/promo-widget.js
python3 - <<'PY'
from pathlib import Path
p = Path("/opt/zdesk/public/index.html")
t = p.read_text()
if 'id="promo-evidenza"' not in t:
    if '    <p>Fonti pubbliche:' in t and '</footer>' in t:
        t = t.replace(
            '  </footer>',
            '    <div id="promo-evidenza" data-promo="zdesk"></div>\n    <p><a href="https://x-zdos.it/launcher/promo/">Lancio e promo</a> · spazi a pagamento 24 ore, etichettati «Sponsorizzato». I clic sono reali.</p>\n  </footer>',
            1,
        )
    else:
        raise SystemExit('zdesk footer hook not found')
if 'promo-widget.js' not in t:
    t = t.replace('</body>', '<script src="overlays/promo-widget.js" defer></script>\n</body>', 1)
p.write_text(t)
print("zdesk live patched")
PY

# rollback script
sed "s/__TS__/$TS/g" "$SRC/rollback.sh" > "$B/rollback.sh"
chmod 755 "$B/rollback.sh"
# also keep a copy next to backup marker

nginx -t
systemctl daemon-reload
systemctl enable --now zdos-promo
systemctl reload nginx
systemctl is-active zdos-promo
echo "BACKUP=$B"
echo "INSTALL_OK"
