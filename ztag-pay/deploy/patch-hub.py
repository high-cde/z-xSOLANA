#!/usr/bin/env python3
"""ZTag Pay · aggiunte idempotenti alle pagine esistenti di x-zdos.it (eseguito da deploy.sh come root).
- menu del logo (site-nav.js): voce «ZTag Pay» in Strumenti
- /legale/termini/: paragrafo 11 su ZTag Pay
- /legale/privacy/: voce ZTag Pay nell'elenco dei dati trattati
© 2026 ZDOS1.3"""
import pathlib, sys
NAV = pathlib.Path("/var/www/x-zdos-portal/current/assets/hub/site-nav.js")
TER = pathlib.Path("/var/www/zdos-sales/legale/termini/index.html")
PRI = pathlib.Path("/var/www/zdos-sales/legale/privacy/index.html")

def patch(p, marker, anchor, add, before=True):
    s = p.read_text()
    if marker in s:
        print("già presente:", p); return
    if anchor not in s:
        print("ATTENZIONE: punto di inserimento non trovato in", p); return
    s = s.replace(anchor, (add + anchor) if before else (anchor + add), 1)
    p.write_text(s); print("aggiornato:", p)

patch(NAV, "/pay/tag/", '      { href: HOME + "/xcloud/prezzi/"',
      '      { href: HOME + "/pay/tag/", label: "ZTag Pay", match: "^/pay/tag/|^/\\\\$" },\n')
patch(TER, "ZTag Pay", "</div>\n\n</main>",
      '<h2>11. ZTag Pay</h2><p>ZTag Pay (<a href="/pay/tag/">x-zdos.it/pay/tag</a>) è un’interfaccia non custodial: ZDOS1.3 non riceve, non detiene e non trasferisce fondi, non ha accesso alle chiavi, non offre saldi, conti in euro, carte o rendimenti e non applica commissioni. Ogni transazione è firmata dall’utente con il proprio wallet ed è definitiva: l’utente è responsabile delle proprie transazioni. È vietato l’uso per servizi sessuali, escort o attività illegali. Dettagli nei <a href="/pay/tag/termini/">termini e privacy di ZTag Pay</a>.</p>\n')
patch(PRI, "ZTag Pay", "<li><b>Dati tecnici.</b>",
      '<li><b>ZTag Pay</b> (pagina <a href="/pay/tag/">ZTag Pay</a>, facoltativo). Conserviamo il $tag scelto, l’indirizzo pubblico del wallet, il nome visibile, il messaggio firmato di collegamento e, se accedi con X, identificativo, username e foto; inoltre richieste e divisioni di pagamento (importo, nota, scadenza, codice di riferimento, stato) e le segnalazioni, con l’indirizzo IP solo come impronta cifrata. Non conserviamo chiavi, saldi o email; le note private dello storico restano nel tuo browser. Il $tag si cancella rilasciandolo; richieste e divisioni si conservano fino a 12 mesi dopo la scadenza. Base giuridica: esecuzione del servizio richiesto. Dettagli nei <a href="/pay/tag/termini/">termini e privacy di ZTag Pay</a>.</li>\n')
