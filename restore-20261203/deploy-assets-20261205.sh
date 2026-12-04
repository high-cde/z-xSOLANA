#!/bin/bash
# Deploy file mancanti (asset sottopagine x-zdos.it, pulizia link morti) 2026-12-05. Solo file, nessun servizio, nessuna modifica nginx.
set -euo pipefail
S=$1; TS=$(date +%Y%m%d-%H%M%S); B=/var/backups/restore-20261203/$TS; mkdir -p $B
cd $S
find var -type f | while read f; do if [ -e "/$f" ]; then mkdir -p "$B/files/$(dirname $f)"; cp -a "/$f" "$B/files/$f"; else echo "/$f" >> $B/new-files.txt; fi; done
cat > $B/rollback.sh <<RB
#!/bin/bash
set -e
[ -d $B/files ] && cp -a $B/files/. /
if [ -f $B/new-files.txt ]; then while read f; do rm -f "\$f"; done < $B/new-files.txt; fi
echo "rollback $TS ok"
RB
chmod 700 $B/rollback.sh
# solo file nuovi o modificati da noi: per i dir lsd-* non sovrascrivere ciò che esiste (cp -n)
for d in lsd-liquidita lsd-revoca lsd-trasparenza; do cp -rn --no-preserve=ownership var/www/$d/. /var/www/$d/; done
for f in $(find var -type f | grep -v -E '^var/www/lsd-'); do install -D -m 644 -o root -g root "$f" "/$f"; done
echo "BACKUP=$B"
