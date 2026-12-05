#!/bin/bash
# Velvet Shop · link minimi (idempotente): voce nel menu della home, link nel piè di pagina della home e dei Termini.
set -e
H=/var/www/ourvelvet/index.html; T=/var/www/ourvelvet/termini/index.html
grep -q 'href="https://ourvelvet.online/shop/"' "$H" || sed -i 's#^\(\s*\)<a class="menu-item" href="https://ourvelvet.online/creator/z-sound/"><span>🎧 Z-Sound · Studio DJ</span><span>→</span></a>#&\n\1<a class="menu-item" href="https://ourvelvet.online/shop/"><span>🛍️ Velvet Shop · file dei creator</span><span>→</span></a>#' "$H"
grep -q 'href="/shop/termini/"' "$H" || sed -i 's#<a href="https://x.com/ZDOS_Core" rel="noopener">X</a>#&<a href="/shop/">Velvet Shop</a><a href="/shop/termini/">Termini Shop</a>#' "$H"
grep -q 'href="/shop/termini/"' "$T" || sed -i 's#<a href="/privacy/">Privacy</a></nav></div></footer>#<a href="/shop/termini/">Termini Shop</a>&#' "$T"
grep -c '/shop/' "$H" "$T"
