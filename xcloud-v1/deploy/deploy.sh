#!/usr/bin/env bash
# Deploy xCLOUD v1 sul VPS. Da eseguire come root nella cartella estratta del pacchetto.
# Backup prima di tutto, rollback.sh scritto prima di toccare nginx/systemd, nginx -t, solo systemctl.
set -euo pipefail
TS="$(date +%Y%m%d-%H%M%S)"; SRC="$(cd "$(dirname "$0")/.." && pwd)"
B="/var/backups/xcloud-$TS"; mkdir -p "$B"; chmod 700 "$B"
CONF=/etc/nginx/sites-available/x-zdos.conf
[ -f "$CONF" ] || CONF="$(readlink -f /etc/nginx/sites-enabled/x-zdos.conf)"
FRESH=0; [ -L /opt/zdos-xcloud/current ] || FRESH=1
# ---- backup ----
cp -a "$CONF" "$B/x-zdos.conf"
cp -a /opt/zdos-ai-gw/server.mjs "$B/aigw-server.mjs"
(readlink -f /opt/zdos-xcloud/current 2>/dev/null || true) > "$B/srv-current.txt"
(readlink -f /var/www/xcloud/current 2>/dev/null || true) > "$B/web-current.txt"
for f in /etc/nginx/snippets/zdos-xcloud.conf /etc/nginx/conf.d/xcloud-limit.conf /etc/systemd/system/zdos-xcloud.service; do [ -f "$f" ] && cp -a "$f" "$B/" || true; done
cat > "$B/rollback.sh" <<RB
#!/usr/bin/env bash
# Rollback xCLOUD $TS. I dati cifrati in /var/lib/zdos-xcloud restano (cancellali a mano solo se vuoi).
set -e
PREV_SRV="\$(cat $B/srv-current.txt)"; PREV_WEB="\$(cat $B/web-current.txt)"
if [ -n "\$PREV_SRV" ]; then
  ln -sfn "\$PREV_SRV" /opt/zdos-xcloud/current; [ -n "\$PREV_WEB" ] && ln -sfn "\$PREV_WEB" /var/www/xcloud/current
  [ -f $B/zdos-xcloud.service ] && cp -a $B/zdos-xcloud.service /etc/systemd/system/zdos-xcloud.service
  systemctl daemon-reload; systemctl restart zdos-xcloud
else
  systemctl disable --now zdos-xcloud-backup.timer 2>/dev/null || true
  systemctl disable --now zdos-xcloud 2>/dev/null || true
  rm -f /etc/systemd/system/zdos-xcloud.service /etc/systemd/system/zdos-xcloud-backup.service /etc/systemd/system/zdos-xcloud-backup.timer
  systemctl daemon-reload
  rm -f /var/www/xcloud/current /opt/zdos-xcloud/current
fi
cp -a $B/x-zdos.conf $CONF
if [ -f $B/zdos-xcloud.conf ]; then cp -a $B/zdos-xcloud.conf /etc/nginx/snippets/zdos-xcloud.conf; else rm -f /etc/nginx/snippets/zdos-xcloud.conf; fi
if [ -f $B/xcloud-limit.conf ]; then cp -a $B/xcloud-limit.conf /etc/nginx/conf.d/xcloud-limit.conf; else rm -f /etc/nginx/conf.d/xcloud-limit.conf; fi
nginx -t && systemctl reload nginx
cp -a $B/aigw-server.mjs /opt/zdos-ai-gw/server.mjs && systemctl restart zdos-ai-gw
echo "Rollback xCLOUD $TS completato"
RB
chmod 700 "$B/rollback.sh"
# ---- utente e cartelle ----
id zdosxcloud >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin zdosxcloud
mkdir -p /opt/zdos-xcloud/releases /var/www/xcloud/releases /etc/zdos-xcloud
REL=/opt/zdos-xcloud/releases/$TS; mkdir -p "$REL"; cp -a "$SRC/server" "$SRC/shared" "$SRC/deploy" "$REL/"
chown -R root:root "$REL"; find "$REL" -type d -exec chmod 755 {} +; find "$REL" -type f -exec chmod 644 {} +
WREL=/var/www/xcloud/releases/$TS; mkdir -p "$WREL"; cp -a "$SRC/web/app" "$SRC/web/landing" "$WREL/"
chown -R www-data:www-data "$WREL"; find "$WREL" -type d -exec chmod 755 {} +; find "$WREL" -type f -exec chmod 644 {} +
# segreto interno per il gateway AI (copia, come per ZDESK)
install -m 640 -o root -g zdosxcloud /etc/zdos-ai-gw/internal.secret /etc/zdos-xcloud/ai-gw.internal
# ---- gateway AI: /v1/assist (additivo) ----
python3 "$SRC/deploy/aigw-assist.patch.py" /opt/zdos-ai-gw/server.mjs
if ! /usr/bin/node --check /opt/zdos-ai-gw/server.mjs; then cp -a "$B/aigw-server.mjs" /opt/zdos-ai-gw/server.mjs; echo "patch ai-gw non valida: ripristinata"; exit 1; fi
if ! cmp -s "$B/aigw-server.mjs" /opt/zdos-ai-gw/server.mjs; then systemctl restart zdos-ai-gw; sleep 2; curl -fsS http://127.0.0.1:8091/health >/dev/null || { cp -a "$B/aigw-server.mjs" /opt/zdos-ai-gw/server.mjs; systemctl restart zdos-ai-gw; echo "ai-gw non risponde: ripristinato"; exit 1; }; fi
# ---- servizio ----
install -m 644 "$SRC/deploy/zdos-xcloud.service" /etc/systemd/system/zdos-xcloud.service
install -m 644 "$SRC/deploy/zdos-xcloud-backup.service" /etc/systemd/system/zdos-xcloud-backup.service
install -m 644 "$SRC/deploy/zdos-xcloud-backup.timer" /etc/systemd/system/zdos-xcloud-backup.timer
ln -sfn "$REL" /opt/zdos-xcloud/current.tmp && mv -Tf /opt/zdos-xcloud/current.tmp /opt/zdos-xcloud/current
ln -sfn "$WREL" /var/www/xcloud/current.tmp && mv -Tf /var/www/xcloud/current.tmp /var/www/xcloud/current
systemctl daemon-reload
systemctl enable zdos-xcloud >/dev/null 2>&1; systemctl restart zdos-xcloud
systemctl enable --now zdos-xcloud-backup.timer >/dev/null 2>&1
sleep 2; curl -fsS http://127.0.0.1:8940/health || { echo "zdos-xcloud non risponde"; bash "$B/rollback.sh"; exit 1; }
# ---- nginx ----
install -m 644 "$SRC/deploy/nginx-zdos-xcloud.conf" /etc/nginx/snippets/zdos-xcloud.conf
install -m 644 "$SRC/deploy/nginx-xcloud-limit.conf" /etc/nginx/conf.d/xcloud-limit.conf
if ! grep -q "snippets/zdos-xcloud.conf" "$CONF"; then
python3 - "$CONF" <<'PY'
import sys
p=sys.argv[1]; s=open(p).read()
a="    include /etc/nginx/snippets/zdos-viaggi.conf;"
assert s.count(a)==1, "anchor"
i=s.index(a); j=s.index("\n",i)
s=s[:j+1]+"    include /etc/nginx/snippets/zdos-xcloud.conf;  # xCLOUD v1 (rollback: /var/backups/xcloud-<ts>/rollback.sh)\n"+s[j+1:]
open(p,"w").write(s)
PY
fi
if ! nginx -t 2>"$B/nginx-t.log"; then cat "$B/nginx-t.log"; bash "$B/rollback.sh"; echo "nginx -t fallito: rollback eseguito"; exit 1; fi
systemctl reload nginx
echo "OK xCLOUD $TS · rollback: bash $B/rollback.sh"
