#!/bin/bash
# Deploy completamento hub 2026-12-04. Uso: deploy.sh <dir_stage>. Backup in /var/backups/restore-20261203/<TS>/ e rollback.sh.
set -euo pipefail
S=$1; TS=$(date +%Y%m%d-%H%M%S); B=/var/backups/restore-20261203/$TS; mkdir -p $B
cd $S
# 1) backup di ogni file che verrà sovrascritto + config nginx
find var etc opt -type f | while read f; do if [ -e "/$f" ]; then mkdir -p "$B/files/$(dirname $f)"; cp -a "/$f" "$B/files/$f"; else echo "/$f" >> $B/new-files.txt; fi; done
cp -a /etc/nginx/sites-available/ourvelvet.conf /etc/nginx/sites-available/x-zdos.conf $B/
# 2) rollback script
cat > $B/rollback.sh <<RB
#!/bin/bash
# Rollback deploy $TS: rimette i file precedenti, toglie quelli nuovi e i servizi aggiunti.
set -e
for u in zdos-social zdos-gateway zdos-promo; do systemctl disable --now \$u 2>/dev/null || true; done
[ -d $B/files ] && cp -a $B/files/. /
if [ -f $B/new-files.txt ]; then while read f; do rm -f "\$f"; done < $B/new-files.txt; fi
rm -rf /var/www/ourvelvet/in-arrivo /var/www/ourvelvet/gateway
cp -a $B/ourvelvet.conf $B/x-zdos.conf /etc/nginx/sites-available/
systemctl daemon-reload
nginx -t && systemctl reload nginx && echo "rollback $TS ok"
RB
chmod 700 $B/rollback.sh
# 3) copia file
cp -a --no-preserve=ownership var/. /var/; cp -a --no-preserve=ownership etc/. /etc/; cp -a --no-preserve=ownership opt/. /opt/
chown -R root:root /var/www/ourvelvet/in-arrivo /var/www/ourvelvet/gateway /var/www/x-zdos-portal/current /var/www/zlang-launcher/promo
find /var/www/ourvelvet/in-arrivo /var/www/ourvelvet/gateway /var/www/x-zdos-portal/current /var/www/zlang-launcher/promo -type d -exec chmod 755 {} + -o -type f -exec chmod 644 {} +
# 4) include nginx (python: modifica solo i blocchi giusti)
python3 - <<'PY'
p='/etc/nginx/sites-available/ourvelvet.conf'; s=open(p).read()
a='    location ~ /\\.(?!well-known) { deny all; }'
if 'ov-hub-complete.conf' not in s:
    assert s.count(a)==1, 'anchor ov'; s=s.replace(a,'    include /etc/nginx/snippets/ov-hub-complete.conf;\n'+a); open(p,'w').write(s)
p='/etc/nginx/sites-available/x-zdos.conf'; s=open(p).read()
a='    include /etc/nginx/snippets/zdos-restore-xzdos.conf;'
if 'xz-hub-complete.conf' not in s:
    assert s.count(a)==1, 'anchor xz'; s=s.replace(a,'    include /etc/nginx/snippets/xz-hub-complete.conf;\n'+a)
    i=s.index(a); old='    location / { try_files $uri $uri/ /index.html; }'; k=s.index(old,i)
    s=s[:k]+'    location / { try_files $uri $uri/ =404; }'+s[k+len(old):]; open(p,'w').write(s)
PY
echo "BACKUP=$B"
