#!/usr/bin/env bash
# Backup xCLOUD: copia coerente del database (VACUUM INTO) + allegati. Contengono solo testo cifrato. Conserva 14 giorni.
set -euo pipefail
D=/var/backups/xcloud-db; TS=$(date +%Y%m%d-%H%M%S); mkdir -p "$D"; chmod 700 "$D"
/opt/node22/bin/node --disable-warning=ExperimentalWarning -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("/var/lib/zdos-xcloud/xcloud.db", { readOnly: true });
db.exec("VACUUM INTO \x27" + process.argv[1] + "\x27");' "$D/xcloud-$TS.db"
tar -C /var/lib/zdos-xcloud -czf "$D/blobs-$TS.tgz" blobs
chmod 600 "$D/xcloud-$TS.db" "$D/blobs-$TS.tgz"
find "$D" -type f -mtime +14 -delete
echo "backup xCLOUD $TS ok"
