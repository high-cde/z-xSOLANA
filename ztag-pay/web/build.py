#!/usr/bin/env python3
"""ZTag Pay · genera le pagine HTML da src/ con intestazione e piè di pagina comuni. © 2026 ZDOS1.3"""
import pathlib
here = pathlib.Path(__file__).parent
inc = {k: (here / f"{k.lower()}.inc").read_text().strip() for k in ("HEAD", "HEADER", "FOOTER")}
out = {"index.html": "index.html", "profilo.html": "profilo.html", "richiesta.html": "richiesta.html", "divisione.html": "divisione.html", "termini.html": "termini/index.html"}
for src, dst in out.items():
    s = (here / "src" / src).read_text()
    for k, v in inc.items():
        s = s.replace("{{" + k + "}}", v)
    p = here / dst
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(s)
    print("ok", dst)
