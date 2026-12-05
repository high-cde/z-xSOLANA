#!/bin/bash
# Rollback Creator Studio / Z-Sound / Atelier (5 dic 2026). Mirato: non tocca le modifiche nginx di altri agenti. (c) ZDOS1.3
set -e
B=$(cd "$(dirname "$0")" && pwd)
rm -rf /var/www/ourvelvet/creator /var/www/ourvelvet/z-sound
cp -a $B/files/creator /var/www/ourvelvet/creator
cp -a $B/files/z-sound /var/www/ourvelvet/z-sound
cp -a $B/files/creator-hub/index.html /var/www/ourvelvet/creator-hub/index.html
F=/etc/nginx/sites-available/ourvelvet.conf
sed -i "/include \/etc\/nginx\/snippets\/ov-creator-studio.conf;/d" $F
sed -i "s/add_header Permissions-Policy \"midi=(self), microphone=(self), camera=(), geolocation=()\" always; }/add_header Permissions-Policy \"midi=(self), microphone=(), camera=(), geolocation=()\" always; }/" $F
rm -f /etc/nginx/snippets/ov-creator-studio.conf
nginx -t && systemctl reload nginx
echo rollback ok
