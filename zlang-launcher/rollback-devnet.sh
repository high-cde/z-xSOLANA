#!/bin/bash
# Rollback della fase devnet/Hub del ZLang Launcher (__TS__): torna alla DEMO v1 (solo statica).
# Ripristina il sito e lo snippet nginx dal backup /var/backups/launcher/__TS__/ . Non tocca altro.
# Per togliere del tutto il launcher usa invece /var/backups/launcher/20261128-2117/rollback.sh
set -e
B=/var/backups/launcher/__TS__
cp -a /etc/nginx/snippets/zdos-launcher.conf $B/zdos-launcher.conf.pre-rollback
cp -a $B/zdos-launcher.conf.v1 /etc/nginx/snippets/zdos-launcher.conf
nginx -t
rm -rf /var/www/zlang-launcher
mkdir -p /var/www/zlang-launcher
tar -C /var/www/zlang-launcher -xzf $B/site-v1.tgz
systemctl reload nginx
echo "rollback devnet/hub completato: torna la demo v1"
