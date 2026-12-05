#!/bin/bash
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S); BK=/var/backups/dia-$TS; S=${DIA_SRC:-/root/dia-stage}
mkdir -p $BK/nginx-snippets
cp -a /etc/nginx/sites-available/x-zdos.conf /etc/nginx/sites-available/ourvelvet.conf $BK/
cp -a /opt/zdesk/public/index.html $BK/zdesk-index.html
cp -a /var/www/ourvelvet/shop/prodotto.html $BK/shop-prodotto.html
cat > $BK/rollback.sh <<RB
#!/bin/bash
# Rollback DIA ($TS): ripristina nginx e HTML, ferma e rimuove il servizio prezzi. Non tocca altro.
set -e
cp -a $BK/x-zdos.conf $BK/ourvelvet.conf /etc/nginx/sites-available/
rm -f /etc/nginx/snippets/zdos-prices.conf /etc/nginx/conf.d/zdos-prices-limit.conf
nginx -t && systemctl reload nginx
cp -a $BK/zdesk-index.html /opt/zdesk/public/index.html
cp -a $BK/shop-prodotto.html /var/www/ourvelvet/shop/prodotto.html
rm -f /opt/zdesk/public/overlays/dia.js /opt/zdesk/public/overlays/dia.css /var/www/ourvelvet/shop/dia-eur.js /var/www/ourvelvet/shop/dia-eur.css
systemctl disable --now zdos-prices 2>/dev/null || true
rm -f /etc/systemd/system/zdos-prices.service; systemctl daemon-reload
echo "rollback DIA completato (codice in /opt/zdos-prices e /etc/zdos-prices lasciato per ispezione)"
RB
chmod +x $BK/rollback.sh
# servizio
id zdosprices >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdosprices
mkdir -p /opt/zdos-prices /etc/zdos-prices
cp -a $S/server.mjs $S/README.md /opt/zdos-prices/; cp -a $S/lib /opt/zdos-prices/
[ -f /etc/zdos-prices/env ] || cp $S/env /etc/zdos-prices/env
chown -R root:root /opt/zdos-prices; chmod -R a+rX /opt/zdos-prices
cp $S/zdos-prices.service /etc/systemd/system/zdos-prices.service
systemctl daemon-reload; systemctl enable --now zdos-prices
sleep 2; curl -fs http://127.0.0.1:8935/api/prices/health >/dev/null
# overlay ZDESK e Shop (file nuovi)
install -m 644 $S/overlays/zdesk/dia.js $S/overlays/zdesk/dia.css /opt/zdesk/public/overlays/
install -o www-data -g www-data -m 644 $S/overlays/shop/dia-eur.js $S/overlays/shop/dia-eur.css /var/www/ourvelvet/shop/
# nginx
install -m 644 $S/nginx/zdos-prices.conf /etc/nginx/snippets/zdos-prices.conf
install -m 644 $S/nginx/zdos-prices-limit.conf /etc/nginx/conf.d/zdos-prices-limit.conf
python3 - <<'PY'
import re
def edit(path, fn):
    s=open(path).read(); n=fn(s)
    if n!=s: open(path,'w').write(n)
INC='    include /etc/nginx/snippets/zdos-prices.conf;  # prezzi DIA (rollback: /var/backups/dia-*/rollback.sh)\n'
def x(s):
    if 'zdos-prices.conf' in s: return s
    s=s.replace('    include /etc/nginx/snippets/zdos-x-auth.conf;\n','    include /etc/nginx/snippets/zdos-x-auth.conf;\n'+INC,1)
    s=s.replace('    include /etc/nginx/snippets/zdos-pay-api.conf;\n    location ^~ /api/firma/ { proxy_pass http://127.0.0.1:8905;','    include /etc/nginx/snippets/zdos-pay-api.conf;\n'+INC+'    location ^~ /api/firma/ { proxy_pass http://127.0.0.1:8905;',1)
    return s
edit('/etc/nginx/sites-available/x-zdos.conf',x)
def o(s):
    if 'zdos-prices.conf' in s: return s
    return re.sub(r'(    include /etc/nginx/snippets/ov-shop\.conf;[^\n]*\n)', lambda m: m.group(1)+INC, s, 1)
edit('/etc/nginx/sites-available/ourvelvet.conf',o)
# tag script
def z(s):
    t='<script src="/overlays/dia.js" defer></script>\n'
    return s if 'overlays/dia.js' in s else s.replace('</body>',t+'</body>',1)
edit('/opt/zdesk/public/index.html',z)
def p(s):
    t='<script src="/shop/dia-eur.js?v=1"></script>\n'
    return s if 'dia-eur.js' in s else s.replace('</body>',t+'</body>',1)
edit('/var/www/ourvelvet/shop/prodotto.html',p)
PY
nginx -t || { echo "nginx -t fallito: rollback"; $BK/rollback.sh; exit 1; }
systemctl reload nginx
echo "OK backup=$BK"
