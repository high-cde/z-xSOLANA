# Pagine "in arrivo" OurVelvet (ripristino 2026-12-03). Stile: /assets/velvet-zdos.css esistente, nessun contenuto inventato.
import os, html
HEAD='''<!doctype html>
<html lang="it" data-vz="legal">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title} · OurVelvet</title>
<meta name="description" content="{desc}">
<meta name="robots" content="{robots}">
<meta name="theme-color" content="#070410">
<link rel="stylesheet" href="/assets/velvet-zdos.css?v=1">
<link rel="icon" href="/assets/vz-coin.png" type="image/png">
<meta property="og:type" content="website"><meta property="og:site_name" content="OurVelvet"><meta property="og:locale" content="it_IT">
<meta property="og:title" content="{title} · OurVelvet"><meta property="og:description" content="{desc}">
<meta property="og:image" content="https://ourvelvet.online/assets/vz-ov.png">
<style>
body{{background:var(--vz-bg);color:var(--vz-ink);font-family:var(--vz-sans);margin:0;min-height:100dvh}}
main{{position:relative;z-index:1;max-width:760px;margin:0 auto;padding:28px 16px 56px}}
h1{{font-family:var(--vz-serif);font-size:clamp(1.7rem,6vw,2.4rem);margin:18px 0 10px;line-height:1.15}}
p{{color:var(--vz-mut);line-height:1.6}}
.soon-card{{border:1px solid var(--vz-line);background:var(--vz-glass);border-radius:var(--vz-r);padding:18px;margin-top:18px}}
.soon-card h2{{font-size:1rem;margin:0 0 10px;color:var(--vz-gold)}}
.soon-links{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}}
.soon-links a{{display:block;padding:12px 14px;border:1px solid var(--vz-line);border-radius:12px;color:var(--vz-ink);text-decoration:none;background:rgba(255,255,255,.03)}}
.soon-links a:hover{{border-color:var(--vz-line-w)}}
.soon-links small{{display:block;color:var(--vz-dim);margin-top:3px}}
.cta{{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}}
</style>
</head>
<body>
<div class="vz-aurora" aria-hidden="true"><i></i><i></i><i></i></div>
<header class="vz-top"><div class="vz-wrap"><a class="vz-lockup" href="/" aria-label="Dom-Coin &amp; Velvet by ZDOS"><span class="vz-logos" aria-hidden="true"><img class="vz-ov" src="/assets/vz-ov.png" width="34" height="34" alt=""><img class="vz-coin" src="/assets/vz-coin.png" width="34" height="34" alt=""></span><span class="vz-name"><b>Dom-Coin <i>&amp;</i> Velvet</b><small>by ZDOS</small></span></a><span class="vz-page">{page}</span><nav class="vz-nav" aria-label="Sezioni"><a href="/magazine/">Magazine</a><a href="/aria/">ARIA</a><a href="/creator-radar/">Creator</a><a href="/radar18/">Radar 18+</a><a href="/mint-lsd/">Dom-Coin</a></nav></div></header>
<main>
<div class="vz-band rose"><span class="k">SOLO ADULTI 18+</span><span>consenso reciproco · safeword ROSSO · nessun minore</span></div>
'''
FOOT='''
</main>
<footer class="vz-foot"><div class="vz-wrap"><a class="vz-lockup" href="/" aria-label="Dom-Coin &amp; Velvet by ZDOS"><span class="vz-logos" aria-hidden="true"><img class="vz-ov" src="/assets/vz-ov.png" width="34" height="34" alt=""><img class="vz-coin" src="/assets/vz-coin.png" width="34" height="34" alt=""></span><span class="vz-name"><b>Dom-Coin <i>&amp;</i> Velvet</b><small>by ZDOS</small></span></a><div class="vz-copy"><p>© ZDOS1.3 · Licenza proprietaria · P.IVA 11040550961</p><p>Solo adulti 18+ · consenso reciproco · safeword <b>ROSSO</b></p></div><nav aria-label="Link utili"><a href="/">Home</a><a href="/magazine/">Magazine</a><a href="/aria/">ARIA</a><a href="/gateway/">Gateway</a><a href="/privacy/">Privacy</a><a href="/termini/">Termini</a><a href="https://discord.gg/4CGZrAAxaq" rel="noopener">Discord</a></nav></div></footer>
</body>
</html>
'''
ALT=[("/creator-radar/","Creator Radar","bacheca creator e profili"),("/creator/","Creator Studio","studio immagini"),("/creator/z-sound/","Z-Sound","studio DJ nel browser"),("/radar18/","Radar 18+","profili e match con consenso"),("/magazine/","Magazine","OurVelvet 18+"),("/aria/","Rivista ARIA","naturismo, lifestyle, viaggio"),("/invita/","Invita","codice invito e punti merito"),("/mint-lsd/","Dom-Coin L$D","token, metadati e liquidità")]
def links(skip):
    return '<div class="soon-links">'+''.join(f'<a href="{h}">{html.escape(t)}<small>{html.escape(d)}</small></a>' for h,t,d in ALT if h!=skip)+'</div>'
SOON=[("bacheca","Bacheca creator","Bacheca","La bacheca creator, lettura e podcast è in ricostruzione dopo il ripristino del server. Nel frattempo i profili e i post dei creator sono nel Creator Radar.","/creator-radar/","Apri Creator Radar"),
("videoteca","Videoteca","Videoteca","La videoteca è in ricostruzione dopo il ripristino del server. Tornerà qui appena il catalogo è di nuovo verificato.","/creator-radar/","Vai ai creator"),
("card","Card utente e gradi","Card","La card utente con handle e gradi è in ricostruzione. Il tuo codice invito e i punti merito restano disponibili nella pagina Invita.","/invita/","Apri Invita"),
("velvet-agi","Velvet AGI · studio AI","Velvet AGI","Lo studio AI conversazionale tornerà quando il servizio sarà di nuovo attivo e verificato. Le immagini si possono già creare nel Creator Studio, con filtro sui contenuti.","/creator/","Apri Creator Studio"),
("znft","zNFT · certificati d'opera","zNFT","La galleria zNFT dei certificati d'opera è in ricostruzione. Era solo su rete di test (devnet), senza valore reale.","/creator-radar/","Vai ai creator")]
for slug,title,page,txt,cta,ctat in SOON:
    os.makedirs(f"in-arrivo/{slug}",exist_ok=True)
    body=f'<h1>{html.escape(title)}</h1>\n<p><span class="vz-page" style="color:var(--vz-gold)">In arrivo</span></p>\n<p>{html.escape(txt)}</p>\n<div class="cta"><a class="vz-btn" href="{cta}">{html.escape(ctat)}</a><a class="vz-btn ghost" href="/">Torna alla home</a></div>\n<section class="soon-card"><h2>Già attivo su OurVelvet</h2>{links(cta)}</section>'
    open(f"in-arrivo/{slug}/index.html","w").write(HEAD.format(title=html.escape(title),desc=html.escape(txt),page=html.escape(page),robots="noindex, follow")+body+FOOT)
body='<h1>Pagina non trovata</h1>\n<p>Questo indirizzo non esiste o è stato spostato. Ecco le sezioni attive di OurVelvet.</p>\n<div class="cta"><a class="vz-btn" href="/">Torna alla home</a></div>\n<section class="soon-card"><h2>Sezioni</h2>'+links("")+'</section>'
open("404.html","w").write(HEAD.format(title="Pagina non trovata",desc="Pagina non trovata su OurVelvet.",page="404",robots="noindex")+body+FOOT)
print("ok")
