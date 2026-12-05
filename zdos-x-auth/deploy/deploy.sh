#!/usr/bin/env bash
# Eseguito SUL SERVER come root, dalla cartella che contiene server/ web/ deploy/ e files/ (copie dei file di sito modificati).
# Il segreto del client X NON è qui: va in /etc/zdos-x/oauth.json via ssh stdin (vedi README).
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S); B=/var/backups/x-auth-$TS; mkdir -p "$B"
SRC=$(cd "$(dirname "$0")/.." && pwd)
RB=$B/rollback.sh
{ echo '#!/usr/bin/env bash'; echo 'set -u'; echo "B=$B"; } > "$RB"
echo 'systemctl disable --now zdos-x-auth 2>/dev/null || true' >> "$RB"
# 1) backup dei file che verranno modificati
while read -r f; do
  [ -f "/$f" ] || continue
  mkdir -p "$B/files/$(dirname "$f")"; cp -a "/$f" "$B/files/$f"
  echo "cp -a \"\$B/files/$f\" \"/$f\"" >> "$RB"
done < "$SRC/deploy/files.list"
cp -a /etc/nginx/sites-enabled/x-zdos.conf "$B/x-zdos.conf" 2>/dev/null || cp -a /etc/nginx/sites-available/x-zdos.conf "$B/x-zdos.conf"
NGX=$(readlink -f /etc/nginx/sites-enabled/x-zdos.conf)
echo "cp -a \"\$B/x-zdos.conf\" \"$NGX\"" >> "$RB"
echo 'rm -f /etc/nginx/snippets/zdos-x-auth.conf /etc/systemd/system/zdos-x-auth.service /opt/zdesk/public/overlays/x-login.js' >> "$RB"
echo 'rm -rf /opt/zdos-x-auth; systemctl daemon-reload; nginx -t && systemctl reload nginx' >> "$RB"
echo 'echo "rollback fatto. Dati utenti in /var/lib/zdos-x-auth e segreti in /etc/zdos-x NON cancellati (rimuoverli a mano se serve)."' >> "$RB"
chmod 700 "$RB"
# 2) utente, cartelle, codice
getent group zdosxauth >/dev/null || groupadd --system zdosxauth
id zdosxauth >/dev/null 2>&1 || useradd --system --gid zdosxauth --home-dir /nonexistent --shell /usr/sbin/nologin zdosxauth
install -d -m 750 -o root -g zdosxauth /etc/zdos-x
[ -f /etc/zdos-x/session.secret ] || { head -c 48 /dev/urandom > /etc/zdos-x/session.secret; }
chown root:zdosxauth /etc/zdos-x/session.secret; chmod 640 /etc/zdos-x/session.secret
rm -rf /opt/zdos-x-auth; install -d -m 755 /opt/zdos-x-auth
cp -a "$SRC/server" "$SRC/web" /opt/zdos-x-auth/
chown -R root:root /opt/zdos-x-auth
install -m 644 "$SRC/deploy/zdos-x-auth.service" /etc/systemd/system/zdos-x-auth.service
install -m 644 "$SRC/deploy/zdos-x-auth.nginx.conf" /etc/nginx/snippets/zdos-x-auth.conf
# 3) file di sito (copie già modificate da edit_sites.py)
python3 "$SRC/deploy/edit_sites.py" /
install -m 644 -o root -g root "$SRC/deploy/zdesk-x-login.js" /opt/zdesk/public/overlays/x-login.js
# 4) nginx: include nel blocco 443 di x-zdos.it (una volta sola)
grep -q 'snippets/zdos-x-auth.conf' "$NGX" || sed -i 's#^\(\s*\)include /etc/nginx/snippets/zdos-viaggi.conf;#\1include /etc/nginx/snippets/zdos-x-auth.conf;\n&#' "$NGX"
nginx -t
systemctl daemon-reload
echo "BACKUP=$B"
