#!/bin/bash
# Contatto Viaggi + paragrafo privacy + modulo avviso SMTP (senza credenziali). Uso: contact-20261205.sh <TS>
set -euo pipefail
TS="$1"; PKG=/root/travel-contact-pkg; B=/var/backups/travel-$TS; mkdir -p $B
PRIV=/var/www/zdos-sales/legale/privacy/index.html
VHTML=/var/www/zdos-viaggi/index.html
VJS=/var/www/zdos-viaggi/assets/viaggi.js
LINKS=/etc/zdos-pay/links.json
cp -a $PRIV $B/privacy-index.html
cp -a $VHTML $B/viaggi-index.html
cp -a $VJS $B/viaggi.js
cp -a /opt/zdos-gateway/server.mjs $B/server.mjs
cp -a /opt/zdos-gateway/biz.mjs $B/biz.mjs
[ -f /opt/zdos-gateway/mail.mjs ] && cp -a /opt/zdos-gateway/mail.mjs $B/mail.mjs.prev || true
cp -a $LINKS $B/links.json
cat > $B/rollback.sh <<RB
#!/bin/bash
# Rollback contatto/privacy/avviso Viaggi ($TS). Ripristina files e gateway; non tocca le richieste nel DB.
set -e
cp -a $B/privacy-index.html $PRIV
cp -a $B/viaggi-index.html $VHTML
cp -a $B/viaggi.js $VJS
cp -a $B/links.json $LINKS
chown root:zdospay $LINKS; chmod 640 $LINKS
cp -a $B/server.mjs /opt/zdos-gateway/server.mjs
cp -a $B/biz.mjs /opt/zdos-gateway/biz.mjs
rm -f /opt/zdos-gateway/mail.mjs
[ -f $B/mail.mjs.prev ] && cp -a $B/mail.mjs.prev /opt/zdos-gateway/mail.mjs || true
# il file smtp.json, se presente, non viene cancellato (contiene credenziali)
systemctl restart zdos-gateway
nginx -t && systemctl reload nginx
echo "Rollback travel contact $TS completato"
RB
chmod 700 $B/rollback.sh

# links.json: aggiunge viaggi_email senza toccare contact_email esistente
python3 - <<'PY'
import json
from pathlib import Path
p=Path("/etc/zdos-pay/links.json")
j=json.loads(p.read_text())
j["viaggi_email"]="Highkali13@proton.me"
p.write_text(json.dumps(j, indent=2)+"\n")
PY
chown root:zdospay $LINKS; chmod 640 $LINKS
python3 -c 'import json; j=json.load(open("/etc/zdos-pay/links.json")); assert j["viaggi_email"].endswith("@proton.me") and j["contact_email"]=="zdos.system@proton.me" and j["active"] is True and len(j["links"])>=10; print("links.json ok, contact_email invariata, nlink", len(j["links"]))'

# istruzioni SMTP (nessuna credenziale)
cat > /etc/zdos-gateway/SMTP.FORMAT <<'FMT'
# Avvisi «nuova richiesta» di /viaggi/. File da creare: /etc/zdos-gateway/smtp.json
# Permessi: 640, proprietario root:zdosgateway. Senza questo file le richieste si salvano comunque, l'avviso non parte.
# Il VPS raggiunge smtp.protonmail.ch:587. Serve un token SMTP Proton (Impostazioni → Posta → Token SMTP),
# da fornire con un campo protetto. Non usare la password dell'account.
#
# Esempio (valori da sostituire):
# {
#   "host": "smtp.protonmail.ch",
#   "port": 587,
#   "starttls": true,
#   "user": "INDIRIZZO@proton.me",
#   "pass": "TOKEN_SMTP",
#   "from": "INDIRIZZO@proton.me",
#   "to": "Highkali13@proton.me"
# }
FMT
chown root:zdosgateway /etc/zdos-gateway/SMTP.FORMAT; chmod 640 /etc/zdos-gateway/SMTP.FORMAT

# gateway
cp $PKG/server/server.mjs $PKG/server/biz.mjs $PKG/server/mail.mjs /opt/zdos-gateway/
chown root:root /opt/zdos-gateway/server.mjs /opt/zdos-gateway/biz.mjs /opt/zdos-gateway/mail.mjs
chmod 644 /opt/zdos-gateway/server.mjs /opt/zdos-gateway/biz.mjs /opt/zdos-gateway/mail.mjs
systemctl restart zdos-gateway
for i in $(seq 1 20); do curl -sf -m2 127.0.0.1:8912/api/gateway/health >/dev/null && break; sleep 0.5; done
curl -sf -m3 127.0.0.1:8912/api/gateway/biz/info >/dev/null || { echo "gateway non risponde"; bash $B/rollback.sh; exit 1; }

# pagine
cp $PKG/web/index.html $VHTML
cp $PKG/web/assets/viaggi.js $VJS
cp $PKG/privacy/index.html $PRIV
chown root:root $VHTML $VJS
chown www-data:www-data $PRIV 2>/dev/null || chown root:root $PRIV
chmod 644 $VHTML $VJS $PRIV

if nginx -t; then systemctl reload nginx; else echo "nginx -t FALLITO"; bash $B/rollback.sh; exit 1; fi
echo "DEPLOY_OK $B"
