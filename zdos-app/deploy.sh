#!/bin/bash
# Aggiorna solo i file statici dell'app (stesso backup/rollback del primo deploy).
set -e
cd /workspace/zdos-app
tar czf /tmp/zapp.tgz -C pwa .
scp -q -i ~/.ssh/dsnx_vps -o BatchMode=yes /tmp/zapp.tgz root@5.189.180.13:/tmp/
/workspace/vps.sh 'set -e; tar xzf /tmp/zapp.tgz -C /var/www/zdos-app; chown -R www-data:www-data /var/www/zdos-app; find /var/www/zdos-app -type f -exec chmod 644 {} +; find /var/www/zdos-app -type d -exec chmod 755 {} +; rm -f /tmp/zapp.tgz; echo deployed'
