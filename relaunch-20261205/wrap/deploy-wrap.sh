#!/usr/bin/env bash
# Wrap 2026-12-05 (DSN-X): via Discord -> X @ZDOS_Core, etichetta VELVET su VelvetMind, limiti scritture VelvetMind, toast ZDESK.
set -euo pipefail
W=/root/relaunch-20261205/wrapdeploy
TS=$(date +%Y%m%d-%H%M%S); BK=/var/backups/relaunch-20261205/$TS-wrap; mkdir -p "$BK"
cd $W/files && find . -type f | sed 's#^\./#/#' > "$BK/files.txt"
tar czf "$BK/files-before.tgz" -C / $(sed 's#^/##' "$BK/files.txt")
cp -a /root/velvetmind-solana/public/index.html "$BK/velvetmind-index.html"
cp -a /etc/nginx/sites-available/mind.x-zdos.it "$BK/mind.x-zdos.it"
cat > "$BK/rollback.sh" <<RB
#!/usr/bin/env bash
set -euo pipefail
tar xzf "$BK/files-before.tgz" -C /
cp -a "$BK/velvetmind-index.html" /root/velvetmind-solana/public/index.html
cp -a "$BK/mind.x-zdos.it" /etc/nginx/sites-available/mind.x-zdos.it
rm -f /etc/nginx/conf.d/zmind-limit.conf
nginx -t && systemctl reload nginx
systemctl restart zdesk
echo "rollback wrap ok ($BK)"
RB
chmod 755 "$BK/rollback.sh"
# 1 file web (mantengo proprietario e permessi esistenti)
while read -r f; do
  own=$(stat -c %u:%g "$f"); mode=$(stat -c %a "$f")
  install -m "$mode" "$W/files$f" "$f"; chown "$own" "$f"
done < "$BK/files.txt"
# 2 VelvetMind: solo testo visibile OV -> VELVET (file statico, niente restart)
sed -i 's#(\$DSN/\$OV/L\$D)#($DSN/VELVET/L$D)#; s#(\$DSN, \$OV, Dom-Coin L\$D)#($DSN, VELVET, Dom-Coin L$D)#; s#| OV:\${j.balances.OV} |#| VELVET:${j.balances.OV} |#' /root/velvetmind-solana/public/index.html
# 3 nginx VelvetMind
install -m 644 $W/zmind-limit.conf /etc/nginx/conf.d/zmind-limit.conf
if ! grep -q zmind_write /etc/nginx/sites-available/mind.x-zdos.it; then
  python3 - "$W/zmind-loc.conf" <<'PY'
import sys
p="/etc/nginx/sites-available/mind.x-zdos.it"; t=open(p).read(); loc=open(sys.argv[1]).read()
a="    location / {\n        proxy_pass http://127.0.0.1:4210;"
assert t.count(a)==1; t=t.replace(a,loc+a); open(p,"w").write(t)
PY
fi
if ! nginx -t; then echo "nginx -t KO: rollback"; bash "$BK/rollback.sh"; exit 1; fi
systemctl reload nginx
systemctl restart zdesk
# zara-bot: se presente resta disabilitato
for u in zara-bot zara; do systemctl list-unit-files "$u.service" >/dev/null 2>&1 && systemctl is-enabled "$u" 2>/dev/null && systemctl disable --now "$u" || true; done
echo "ok wrap: $BK"
