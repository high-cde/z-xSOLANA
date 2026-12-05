#!/usr/bin/env bash
# Ripristino Radar della Carne (DSN-X, 2026-12-05). Eseguire come root dal pacchetto scompattato in $PWD.
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S); B=/var/backups/radar-restore-$TS
mkdir -p "$B/files"
W=/var/www/velvethub/dist/public/radar
cp -a /etc/nginx/sites-available/ourvelvet.conf "$B/files/ourvelvet.conf"
cp -a $W "$B/files/radar-web"
cp -a /var/www/ourvelvet/creator-hub/index.html "$B/files/creator-hub-index.html"
cp -a /var/www/ourvelvet/index.html "$B/files/ov-index.html"
cp -a /var/www/ourvelvet/assets/home-completa.html "$B/files/home-completa.html"
cat > "$B/rollback.sh" <<RB
#!/usr/bin/env bash
set -euo pipefail
D="$B/files"
systemctl stop velvet-radar 2>/dev/null || true
systemctl disable velvet-radar 2>/dev/null || true
rm -f /etc/systemd/system/velvet-radar.service /etc/nginx/snippets/ov-radar-game.conf
systemctl daemon-reload
cp -a "\$D/ourvelvet.conf" /etc/nginx/sites-available/ourvelvet.conf
cp -a "\$D/radar-web/." $W/
cp -a "\$D/creator-hub-index.html" /var/www/ourvelvet/creator-hub/index.html
cp -a "\$D/ov-index.html" /var/www/ourvelvet/index.html
cp -a "\$D/home-completa.html" /var/www/ourvelvet/assets/home-completa.html
nginx -t && systemctl reload nginx
echo "Rollback completato. Dati in /var/lib/velvet-radar e chiave in /etc/velvet-radar NON cancellati (rimuovi a mano se vuoi)."
RB
chmod +x "$B/rollback.sh"
echo "$B" > /var/backups/radar-restore-LAST
# backend
id www-data >/dev/null
python3 -c "import PIL, nacl" 2>/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-pil python3-nacl >/dev/null
install -d -o www-data -g www-data -m 750 /opt/velvet-radar /var/lib/velvet-radar /etc/velvet-radar
install -o root -g www-data -m 644 service/server.py /opt/velvet-radar/server.py
install -m 644 systemd/velvet-radar.service /etc/systemd/system/velvet-radar.service
# web
install -o www-data -g www-data -m 644 web/index.html $W/index.html
install -o www-data -g www-data -m 644 web/radar.js $W/radar.js
install -o www-data -g www-data -m 644 live/creator-hub/index.html /var/www/ourvelvet/creator-hub/index.html
install -o www-data -g www-data -m 644 live/ourvelvet/index.html /var/www/ourvelvet/index.html
install -o www-data -g www-data -m 644 live/ourvelvet/assets/home-completa.html /var/www/ourvelvet/assets/home-completa.html
# nginx
install -m 644 nginx/ov-radar-game.conf /etc/nginx/snippets/ov-radar-game.conf
if ! grep -q "ov-radar-game.conf" /etc/nginx/sites-available/ourvelvet.conf; then
  sed -i 's#^\(\s*\)include /etc/nginx/snippets/ov-hub-complete.conf;#\1include /etc/nginx/snippets/ov-radar-game.conf;\n&#' /etc/nginx/sites-available/ourvelvet.conf
fi
nginx -t
systemctl daemon-reload
systemctl enable --now velvet-radar
sleep 2
systemctl is-active velvet-radar
systemctl reload nginx
echo "OK. Rollback: bash $B/rollback.sh"
