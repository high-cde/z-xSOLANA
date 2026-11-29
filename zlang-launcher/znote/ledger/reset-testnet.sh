#!/bin/sh
# Azzera i saldi di prova del TESTNET (solo su richiesta di doc). Usa systemctl, mai pkill.
set -e
systemctl stop znote-ledger
rm -f /var/lib/private/znote-ledger/ledger.db*
systemctl start znote-ledger
echo "testnet azzerato"
