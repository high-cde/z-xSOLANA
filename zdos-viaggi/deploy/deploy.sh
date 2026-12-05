#!/bin/bash
# Deploy ZDOS1.3 Viaggi. Uso: deploy.sh <TS>; pacchetto in /root/travel-pkg. Backup + nginx -t + rollback.
set -euo pipefail
TS="$1"; PKG=/root/travel-pkg; B=/var/backups/travel-$TS; mkdir -p $B
NG=/etc/nginx/sites-enabled/x-zdos.conf; SM=/var/www/x-zdos-portal/current/sitemap.xml
cp -a $NG $B/x-zdos.conf; cp -a /opt/zdos-gateway/server.mjs $B/server.mjs; cp -a $SM $B/sitemap.xml
[ -f /opt/zdos-gateway/biz.mjs ] && cp -a /opt/zdos-gateway/biz.mjs $B/biz.mjs.prev || true
if command -v sqlite3 >/dev/null; then sqlite3 /var/lib/zdos-gateway/gateway.db ".backup $B/gateway.db"; else cp -a /var/lib/zdos-gateway/gateway.db* $B/ 2>/dev/null || true; fi
cat > $B/rollback.sh <<RB
#!/bin/bash
# Rollback ZDOS1.3 Viaggi ($TS): ripristina nginx x-zdos, sitemap e gateway; toglie /viaggi/. Le richieste salvate (tabella biz_requests) restano nel DB.
set -e
cp -a $B/x-zdos.conf $NG; cp -a $B/sitemap.xml $SM
rm -f /etc/nginx/snippets/zdos-viaggi.conf; rm -rf /var/www/zdos-viaggi
cp -a $B/server.mjs /opt/zdos-gateway/server.mjs; rm -f /opt/zdos-gateway/biz.mjs; [ -f $B/biz.mjs.prev ] && cp -a $B/biz.mjs.prev /opt/zdos-gateway/biz.mjs || true
systemctl restart zdos-gateway
nginx -t && systemctl reload nginx
echo "Rollback viaggi $TS completato"
RB
chmod 700 $B/rollback.sh
# gateway (servizio esistente)
cp $PKG/server/server.mjs $PKG/server/biz.mjs /opt/zdos-gateway/; chown root:root /opt/zdos-gateway/server.mjs /opt/zdos-gateway/biz.mjs; chmod 644 /opt/zdos-gateway/server.mjs /opt/zdos-gateway/biz.mjs
systemctl restart zdos-gateway
for i in $(seq 1 20); do curl -sf -m2 127.0.0.1:8912/api/gateway/health >/dev/null && break; sleep 0.5; done
curl -sf -m3 127.0.0.1:8912/api/gateway/biz/info -o /dev/null || { echo "gateway non risponde"; bash $B/rollback.sh; exit 1; }
# web
rm -rf /var/www/zdos-viaggi; cp -a $PKG/web /var/www/zdos-viaggi; chown -R root:root /var/www/zdos-viaggi; find /var/www/zdos-viaggi -type d -exec chmod 755 {} \; ; find /var/www/zdos-viaggi -type f -exec chmod 644 {} \;
# nginx
cp $PKG/deploy/zdos-viaggi.conf /etc/nginx/snippets/zdos-viaggi.conf
python3 - "$NG" "$B" <<'PY'
import sys,re
p,b=sys.argv[1:3]; s=open(p).read()
if "zdos-viaggi.conf" not in s:
    a="    include /etc/nginx/snippets/zdos-restore-xzdos.conf;\n"
    if s.count(a)!=1: sys.exit("ancora x-zdos non trovata")
    s=s.replace(a,a+"    include /etc/nginx/snippets/zdos-viaggi.conf;  # Viaggi SFW (rollback: %s/rollback.sh)\n"%b,1)
    z="    location ^~ /rivista { return 301 https://ourvelvet.online/aria/; }\n"
    if s.count(z)==1: s=s.replace(z,z+"    location ^~ /viaggi { return 301 https://x-zdos.it/viaggi/; }\n",1)
    open(p,"w").write(s)
PY
grep -q "zdos-viaggi.conf" $NG
grep -q "/viaggi/" $SM || sed -i 's#</urlset>#  <url><loc>https://x-zdos.it/viaggi/</loc><lastmod>2026-12-05</lastmod></url>\n</urlset>#' $SM
if nginx -t; then systemctl reload nginx; else echo "nginx -t FALLITO: rollback"; bash $B/rollback.sh; exit 1; fi
echo "DEPLOY_OK $B"
