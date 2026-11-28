#!/bin/bash
# Rollback quiz a temi (ov-agents). Ripristina server.mjs originale e rimuove il banco domande.
set -e
cp /var/backups/ov-radar/20261128-2236/ov-agents-server.mjs.orig /opt/ov-agents/server.mjs
rm -f /opt/ov-agents/quiz-bank.json
systemctl restart ov-agents
echo "rollback quiz OK"
