#!/bin/bash
# Deploy Velvet Ciclo su ourvelvet.online/ciclo/ (DSN-X). Uso: ./deploy.sh  (dalla cartella ourvelvet-ciclo)
# Fa backup + rollback.sh in /var/backups/ciclo-<timestamp>/, poi copia i file, aggiunge l'include nginx e la voce nel menu.
set -euo pipefail
SSH="ssh -i $HOME/.ssh/dsnx_vps -o BatchMode=yes root@5.189.180.13"
TS=$(date +%Y%m%d-%H%M%S)
cd "$(dirname "$0")"
tar czf - www nginx | $SSH "set -e; mkdir -p /tmp/ciclo-in && rm -rf /tmp/ciclo-in/* && tar xzf - -C /tmp/ciclo-in
BK=/var/backups/ciclo-$TS; mkdir -p \$BK
CONF=\$(readlink -f /etc/nginx/sites-enabled/ourvelvet.conf)
cp -a \$CONF \$BK/ourvelvet.conf.orig; cp -a /var/www/ourvelvet/index.html \$BK/index.html.orig
[ -d /var/www/ourvelvet/ciclo ] && cp -a /var/www/ourvelvet/ciclo \$BK/ciclo.prev || true
cat > \$BK/rollback.sh <<RB
#!/bin/bash
# Rollback Velvet Ciclo: toglie l'include nginx, la voce di menu e la cartella /ciclo/. Non tocca altro.
set -e
CONF=\\\$(readlink -f /etc/nginx/sites-enabled/ourvelvet.conf)
cp -a \\\$CONF /var/backups/ciclo-$TS/ourvelvet.conf.before-rollback
sed -i '/ov-ciclo.conf/d' \\\$CONF
sed -i '/ourvelvet.online\\/ciclo\\//d' /var/www/ourvelvet/index.html
rm -rf /var/www/ourvelvet/ciclo /etc/nginx/snippets/ov-ciclo.conf /etc/nginx/snippets/ov-ciclo-headers.conf
nginx -t && systemctl reload nginx && echo rollback-ok
RB
chmod +x \$BK/rollback.sh
# file
mkdir -p /var/www/ourvelvet/ciclo; rsync -a --delete /tmp/ciclo-in/www/ /var/www/ourvelvet/ciclo/
chown -R www-data:www-data /var/www/ourvelvet/ciclo 2>/dev/null || true
install -m 644 /tmp/ciclo-in/nginx/ov-ciclo.conf /tmp/ciclo-in/nginx/ov-ciclo-headers.conf /etc/nginx/snippets/
python3 - <<PY
import os,re
conf=os.path.realpath('/etc/nginx/sites-enabled/ourvelvet.conf'); s=open(conf).read()
if 'ov-ciclo.conf' not in s:
    k='    include /etc/nginx/snippets/ov-hub-complete.conf;'
    assert k in s
    s=s.replace(k,'    include /etc/nginx/snippets/ov-ciclo.conf;\n'+k,1); open(conf,'w').write(s)
ix='/var/www/ourvelvet/index.html'; t=open(ix).read()
if 'ourvelvet.online/ciclo/' not in t:
    anchor='<a class=\"menu-item\" href=\"https://ourvelvet.online/aria/\"><span>🌿 Rivista ARIA</span><span>→</span></a>'
    assert anchor in t
    t=t.replace(anchor,anchor+'\n  <a class=\"menu-item\" href=\"https://ourvelvet.online/ciclo/\"><span>🌙 Velvet Ciclo · calendario privato</span><span>→</span></a>',1); open(ix,'w').write(t)
PY
nginx -t && systemctl reload nginx && echo deploy-ok \$BK"
