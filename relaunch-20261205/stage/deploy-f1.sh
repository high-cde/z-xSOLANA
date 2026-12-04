#!/usr/bin/env bash
# F1 relaunch 2026-12-05 (DSN-X): ZDESK v2 (sola lettura) + zdos-pay (webhook Stripe, Pro) + zdos-ai-gw + dominio zdesk in zdos-firma.
# I segreti NON sono in questo script: arrivano a parte via stdin SSH (vedi write-secrets).
set -euo pipefail
ST=/root/relaunch-20261205/stage
TS=$(date +%Y%m%d-%H%M%S)
BK=/var/backups/relaunch-20261205/$TS-f1
mkdir -p "$BK"
echo "[backup] $BK"
cp -a /opt/zdos-firma/server.mjs "$BK/zdos-firma-server.mjs"
for d in /opt/zdesk /opt/zdos-pay /opt/zdos-ai-gw; do [ -d "$d" ] && cp -a "$d" "$BK/$(basename $d)" || true; done
for u in zdesk zdos-pay zdos-ai-gw; do [ -e /etc/systemd/system/$u.service ] && cp -a /etc/systemd/system/$u.service "$BK/" || true; done
cat > "$BK/rollback.sh" <<RB
#!/usr/bin/env bash
# Rollback F1 $TS: ferma e disabilita zdesk, zdos-pay, zdos-ai-gw; ripristina zdos-firma. Chiavi in /etc/* e dati in /var/lib/* restano (non cancellati).
set -euo pipefail
systemctl disable --now zdesk zdos-pay zdos-ai-gw 2>/dev/null || true
cp -a "$BK/zdos-firma-server.mjs" /opt/zdos-firma/server.mjs && systemctl restart zdos-firma
for d in zdesk zdos-pay zdos-ai-gw; do if [ -d "$BK/\$d" ]; then rm -rf /opt/\$d; cp -a "$BK/\$d" /opt/\$d; fi; done
echo "rollback F1 completato ($BK). Per togliere anche le rotte nginx di zdesk/pay usa il rollback F0."
RB
chmod 755 "$BK/rollback.sh"

echo "[1] utenti"
id zdesk >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdesk
id zdospay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdospay
id zdosaigw >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zdosaigw

echo "[2] zdos-firma: dominio zdesk.x-zdos.it"
install -m 644 "$ST/opt/zdos-firma/server.mjs" /opt/zdos-firma/server.mjs
systemctl restart zdos-firma

echo "[3] zdos-pay"
install -d -m 755 /opt/zdos-pay/lib
install -m 644 "$ST/opt/zdos-pay/server.mjs" /opt/zdos-pay/server.mjs
install -m 644 "$ST/opt/zdos-pay/lib/"*.mjs /opt/zdos-pay/lib/
install -m 644 "$ST/opt/zdos-pay/zdos-pay-ctl.mjs" /opt/zdos-pay/zdos-pay-ctl.mjs
printf '#!/bin/sh\nexec /opt/node22/bin/node --disable-warning=ExperimentalWarning /opt/zdos-pay/zdos-pay-ctl.mjs "$@"\n' > /usr/local/sbin/zdos-pay-ctl; chmod 755 /usr/local/sbin/zdos-pay-ctl
install -d -m 750 -o root -g zdospay /etc/zdos-pay
[ -e /etc/zdos-pay/links.json ] || install -m 640 -o root -g zdospay "$ST/opt/zdos-pay/links.json" /etc/zdos-pay/links.json
install -m 644 "$ST/opt/zdos-pay/KEY.FORMAT" /etc/zdos-pay/KEY.FORMAT
install -m 644 "$ST/systemd/zdos-pay.service" /etc/systemd/system/zdos-pay.service

echo "[4] zdos-ai-gw"
install -d -m 755 /opt/zdos-ai-gw
install -m 644 "$ST/opt/zdos-ai-gw/"* /opt/zdos-ai-gw/
install -d -m 750 -o root -g zdosaigw /etc/zdos-ai-gw
[ -e /etc/zdos-ai-gw/config.json ] || install -m 640 -o root -g zdosaigw "$ST/opt/zdos-ai-gw/config.json" /etc/zdos-ai-gw/config.json
if [ ! -s /etc/zdos-ai-gw/internal.secret ]; then umask 077; head -c 32 /dev/urandom | base64 | tr -d '=+/\n' > /etc/zdos-ai-gw/internal.secret; fi
chown root:zdosaigw /etc/zdos-ai-gw/internal.secret; chmod 640 /etc/zdos-ai-gw/internal.secret
install -d -m 750 -o root -g zdesk /etc/zdesk
install -m 640 -o root -g zdesk /etc/zdos-ai-gw/internal.secret /etc/zdesk/ai-gw.internal
install -m 644 "$ST/systemd/zdos-ai-gw.service" /etc/systemd/system/zdos-ai-gw.service

echo "[5] zdesk v2"
rm -rf /opt/zdesk.new; mkdir -p /opt/zdesk.new
cp -a "$ST/opt/zdesk/." /opt/zdesk.new/
mkdir -p /opt/zdesk.new/desk
[ -d /opt/zdesk/desk ] && cp -a /opt/zdesk/desk/. /opt/zdesk.new/desk/ || true
chown -R root:root /opt/zdesk.new; chown -R zdesk:zdesk /opt/zdesk.new/desk
rm -rf /opt/zdesk.prev; [ -d /opt/zdesk ] && mv /opt/zdesk /opt/zdesk.prev || true
mv /opt/zdesk.new /opt/zdesk
install -m 644 "$ST/systemd/zdesk.service" /etc/systemd/system/zdesk.service

systemctl daemon-reload
systemctl enable --now zdos-ai-gw zdos-pay zdesk
sleep 4
systemctl is-active zdos-firma zdos-ai-gw zdos-pay zdesk
nginx -t && systemctl reload nginx
echo "ok F1: backup $BK"
